package forgetable.gateway;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * A browser stand-in for tests: one WebSocket connection to the gateway that records every message.
 * With {@link #autoPlay} on it plays like a very passive human: it presses OK when OK is enabled,
 * otherwise Cancel, otherwise clicks its first hand card (e.g. to discard down to hand size), and
 * answers every question with its default. It never casts anything on purpose.
 */
final class TestClient implements WebSocket.Listener {

    static final String ORIGIN = "http://localhost:8080";
    static final ObjectMapper JSON = new ObjectMapper();

    final List<JsonNode> received = Collections.synchronizedList(new ArrayList<>());
    volatile boolean autoPlay;

    private final StringBuilder partial = new StringBuilder();
    private volatile JsonNode lastState;
    private WebSocket ws;

    static TestClient connect(int port) throws Exception {
        TestClient client = new TestClient();
        client.ws = HttpClient.newHttpClient().newWebSocketBuilder()
                .header("Origin", ORIGIN)
                .buildAsync(URI.create("ws://127.0.0.1:" + port + "/ws"), client)
                .get(10, TimeUnit.SECONDS);
        client.await("welcome", m -> true, Duration.ofSeconds(10));
        return client;
    }

    // ------------------------------------------------------------------ sending

    void send(String json) {
        ws.sendText(json, true).join();
    }

    void send(JsonNode message) {
        send(message.toString());
    }

    /** Sends a message built from alternating keys and values, e.g. msg("type", "setReady", "ready", true). */
    void msg(Object... keyValues) {
        ObjectNode node = JSON.createObjectNode();
        for (int i = 0; i < keyValues.length; i += 2) {
            String key = (String) keyValues[i];
            Object value = keyValues[i + 1];
            if (value == null) {
                node.putNull(key);
            } else if (value instanceof Boolean b) {
                node.put(key, b);
            } else if (value instanceof Integer n) {
                node.put(key, n);
            } else {
                node.put(key, value.toString());
            }
        }
        send(node);
    }

    void close() {
        ws.sendClose(WebSocket.NORMAL_CLOSURE, "done").join();
    }

    /** Drops the connection without a goodbye, like a closed laptop lid. */
    void abort() {
        ws.abort();
    }

    // ------------------------------------------------------------------ waiting

    /** Waits until a message of this type matching the condition has been received (any time so far). */
    JsonNode await(String type, Predicate<JsonNode> condition, Duration timeout) throws InterruptedException {
        long until = System.nanoTime() + timeout.toNanos();
        while (System.nanoTime() < until) {
            synchronized (received) {
                for (JsonNode m : received) {
                    if (type.equals(m.path("type").asText()) && condition.test(m)) {
                        return m;
                    }
                }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("no '" + type + "' message within " + timeout + "; last: " + tail());
    }

    List<JsonNode> ofType(String type) {
        List<JsonNode> out = new ArrayList<>();
        synchronized (received) {
            for (JsonNode n : received) {
                if (type.equals(n.path("type").asText())) {
                    out.add(n);
                }
            }
        }
        return out;
    }

    String tail() {
        synchronized (received) {
            int from = Math.max(0, received.size() - 5);
            return received.subList(from, received.size()).toString();
        }
    }

    // ------------------------------------------------------------------ WebSocket listener

    @Override
    public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {
        partial.append(data);
        if (last) {
            String text = partial.toString();
            partial.setLength(0);
            try {
                handle(JSON.readTree(text));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }
        socket.request(1);
        return CompletableFuture.completedFuture(null);
    }

    private void handle(JsonNode msg) throws Exception {
        received.add(msg);
        String type = msg.path("type").asText();
        if ("state".equals(type)) {
            lastState = msg.path("state");
        }
        if (!autoPlay) {
            return;
        }
        switch (type) {
            case "buttons" -> {
                if (msg.path("okEnabled").asBoolean()) {
                    send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
                } else if (msg.path("cancelEnabled").asBoolean()) {
                    send("{\"type\":\"action\",\"action\":{\"kind\":\"cancel\"}}");
                } else {
                    Integer card = firstOwnHandCard();
                    if (card != null) {
                        send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + card + "}}");
                    }
                }
            }
            case "request" -> send(defaultReply(msg.path("requestId").asInt(), msg.path("request")));
            default -> {
            }
        }
    }

    private Integer firstOwnHandCard() {
        JsonNode state = lastState;
        if (state == null) {
            return null;
        }
        int you = state.path("youId").asInt();
        for (JsonNode p : state.path("players")) {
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
}
