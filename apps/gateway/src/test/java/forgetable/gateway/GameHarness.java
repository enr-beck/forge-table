package forgetable.gateway;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.server.GatewayServer;

/**
 * Plays ONE complete game (human vs AI) through the real gateway and records every message
 * the browser side receives. The "human" is a bot that never casts anything on purpose:
 * it presses OK when OK is enabled, otherwise Cancel, otherwise it clicks its first hand card
 * (e.g. to discard down to hand size), and answers every question with its default.
 * The AI wins eventually.
 *
 * The recording is shared by all test classes in the same JVM, so Forge loads and plays once.
 */
final class GameHarness {

    static final String ORIGIN = "http://localhost:8080";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static Transcript transcript;

    /** What the client received, in order, plus whether the game ended in time. */
    record Transcript(List<JsonNode> received, boolean finished) {

        List<JsonNode> ofType(String type) {
            List<JsonNode> out = new ArrayList<>();
            for (JsonNode n : received) {
                if (type.equals(n.path("type").asText())) {
                    out.add(n);
                }
            }
            return out;
        }
    }

    private GameHarness() {
    }

    static synchronized Transcript play() throws Exception {
        if (transcript == null) {
            transcript = playOnce();
        }
        return transcript;
    }

    private static Transcript playOnce() throws Exception {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        GatewayServer server = new GatewayServer(List.of(ORIGIN), 65536);
        int port = server.start("127.0.0.1", 0);
        String deck = Files.readString(Path.of("../../decks/red-aggro.txt"));
        List<JsonNode> received = Collections.synchronizedList(new ArrayList<>());
        CountDownLatch gameOver = new CountDownLatch(1);
        try {
            Bot bot = new Bot(deck, received, gameOver);
            WebSocket ws = HttpClient.newHttpClient().newWebSocketBuilder()
                    .header("Origin", ORIGIN)
                    .buildAsync(URI.create("ws://127.0.0.1:" + port + "/ws"), bot)
                    .get(10, TimeUnit.SECONDS);
            boolean finished = gameOver.await(240, TimeUnit.SECONDS);
            ws.sendClose(WebSocket.NORMAL_CLOSURE, "done");
            return new Transcript(List.copyOf(received), finished);
        } finally {
            server.stop();
        }
    }

    /** WebSocket listener that plays like a very passive human. */
    private static final class Bot implements WebSocket.Listener {

        private final String deck;
        private final List<JsonNode> received;
        private final CountDownLatch gameOver;
        private final StringBuilder partial = new StringBuilder();
        private JsonNode lastState;

        Bot(String deck, List<JsonNode> received, CountDownLatch gameOver) {
            this.deck = deck;
            this.received = received;
            this.gameOver = gameOver;
        }

        @Override
        public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
            partial.append(data);
            if (last) {
                String text = partial.toString();
                partial.setLength(0);
                try {
                    handle(ws, JSON.readTree(text));
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }
            ws.request(1);
            return CompletableFuture.completedFuture(null);
        }

        private void handle(WebSocket ws, JsonNode msg) throws Exception {
            received.add(msg);
            switch (msg.path("type").asText()) {
                case "welcome" -> {
                    ObjectNode start = JSON.createObjectNode();
                    start.put("type", "startVsAi");
                    start.put("playerName", "Bot");
                    start.put("deck", deck);
                    start.putNull("aiDeck");
                    send(ws, start);
                }
                case "state" -> lastState = msg.path("state");
                case "buttons" -> {
                    if (msg.path("okEnabled").asBoolean()) {
                        send(ws, JSON.readTree("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}"));
                    } else if (msg.path("cancelEnabled").asBoolean()) {
                        send(ws, JSON.readTree("{\"type\":\"action\",\"action\":{\"kind\":\"cancel\"}}"));
                    } else {
                        Integer card = firstOwnHandCard();
                        if (card != null) {
                            send(ws, JSON.readTree("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + card + "}}"));
                        }
                    }
                }
                case "request" -> send(ws, defaultReply(msg.path("requestId").asInt(), msg.path("request")));
                case "gameOver" -> gameOver.countDown();
                default -> {
                }
            }
        }

        private Integer firstOwnHandCard() {
            if (lastState == null) {
                return null;
            }
            int you = lastState.path("youId").asInt();
            for (JsonNode p : lastState.path("players")) {
                if (p.path("id").asInt() == you && p.path("hand").size() > 0) {
                    return p.path("hand").get(0).path("id").asInt();
                }
            }
            return null;
        }

        private static JsonNode defaultReply(int requestId, JsonNode request) {
            ObjectNode reply = JSON.createObjectNode();
            reply.put("type", "reply");
            reply.put("requestId", requestId);
            ObjectNode value = reply.putObject("value");
            switch (request.path("kind").asText()) {
                case "confirm" -> {
                    value.put("kind", "confirm");
                    value.put("yes", request.path("defaultYes").asBoolean());
                }
                case "choose" -> {
                    value.put("kind", "indices");
                    ArrayNode idx = value.putArray("indices");
                    for (int i = 0; i < request.path("min").asInt(); i++) {
                        idx.add(i);
                    }
                }
                case "order" -> {
                    value.put("kind", "indices");
                    ArrayNode idx = value.putArray("indices");
                    for (int i = 0; i < request.path("max").asInt(); i++) {
                        idx.add(i);
                    }
                }
                case "input" -> {
                    value.put("kind", "text");
                    JsonNode initial = request.path("initial");
                    if (initial.isNull()) {
                        value.putNull("text");
                    } else {
                        value.put("text", initial.asText());
                    }
                }
                case "distribute" -> {
                    value.put("kind", "amounts");
                    ArrayNode amounts = value.putArray("amounts");
                    int targets = request.path("targets").size();
                    for (int i = 0; i < targets; i++) {
                        amounts.add(i == 0 ? request.path("total").asInt() : 0);
                    }
                }
                default -> throw new IllegalStateException("unknown request kind " + request);
            }
            return reply;
        }

        private static void send(WebSocket ws, JsonNode message) {
            ws.sendText(message.toString(), true).join();
        }
    }

    static Duration timeout() {
        return Duration.ofSeconds(240);
    }
}
