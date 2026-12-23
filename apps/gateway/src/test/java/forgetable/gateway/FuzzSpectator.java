package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * A spectator (phase 051) in every fuzz game: it watches the room and, after the game, says what it saw that it must
 * not have seen. A spectator may see only what every player may see, so the main check compares it with the fuzz
 * bots' own views: every card name the spectator saw for a hand, library or face-down card (and every other face), each
 * bot must have seen for that card id at some point of the game. With two bots (Commander) that also catches a spectator who sees what only seat 0 may see; the feed is
 * read from seat 0's GUI. With one bot it catches cards only the AI may see, and a named card in a human player's hand
 * is reported on its own (it may be right after a "reveal your hand", so the transcript says which).
 */
final class FuzzSpectator {

    /** What a spectator never gets: everything that asks a player for something, and errors. */
    private static final List<String> NEVER = List.of("prompt", "buttons", "selection", "request", "tip", "error");

    final TestClient client;
    private final ScheduledExecutorService pings = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "fuzz-spectator-ping");
        t.setDaemon(true);
        return t;
    });

    private FuzzSpectator(TestClient client) {
        this.client = client;
    }

    /** Watches the room with this invite code; works in the lobby and while the game runs. */
    static FuzzSpectator watch(int port, String code) throws Exception {
        TestClient client = TestClient.connect(port);
        FuzzSpectator spectator = new FuzzSpectator(client);
        client.msg("type", "watchRoom", "code", code, "playerName", "Watcher");
        client.await("watching", m -> true, Duration.ofSeconds(10));
        // A spectator sends nothing by itself; the browser pings, so do we, or the heartbeat closes the connection.
        spectator.pings.scheduleAtFixedRate(() -> client.send("{\"type\":\"ping\"}"), 10, 10, TimeUnit.SECONDS);
        return spectator;
    }

    /**
     * What went wrong for the spectator. bots = the fuzz bots' connections (their states are the reference);
     * gameOverWinner = the winner a bot got with gameOver ("" = draw), null if no bot saw the game end.
     */
    List<String> problems(List<TestClient> bots, String gameOverWinner) throws InterruptedException {
        List<String> problems = new ArrayList<>();
        if (gameOverWinner != null) {
            try {
                JsonNode over = client.await("gameOver", m -> true, Duration.ofSeconds(10));
                String winner = over.path("winner").asText("");
                if (!winner.equals(gameOverWinner)) {
                    problems.add("spectator: gameOver with winner '" + winner + "', the players got '" + gameOverWinner
                            + "'");
                }
            } catch (AssertionError e) {
                problems.add("spectator: no gameOver, the players got one");
            }
        }
        pings.shutdownNow();
        for (String type : NEVER) {
            if (!client.ofType(type).isEmpty()) {
                problems.add(
                        "spectator got " + type + ": " + client.ofType(type).get(0));
            }
        }
        List<JsonNode> states = client.ofType("state");
        if (states.isEmpty()) {
            problems.add("spectator got no state");
        }
        List<Map<Integer, Set<String>>> seen = new ArrayList<>();
        for (TestClient bot : bots) {
            Map<Integer, Set<String>> names = new HashMap<>();
            for (JsonNode m : bot.ofType("state")) {
                names(m.path("state"), names, false);
            }
            seen.add(names);
        }
        Set<String> reported = new HashSet<>();
        for (JsonNode m : states) {
            JsonNode state = m.path("state");
            if (!state.path("youId").isNull()) {
                report(problems, reported, "spectator state with youId " + state.path("youId"));
            }
            MessageChecks.hiddenCards(state, (what, detail) -> {
                if (!what.startsWith("TO CHECK")) {
                    report(problems, reported, "spectator: " + what + ": " + detail);
                }
            });
            if (bots.size() == 1) {
                int botId = botPlayerId(bots.get(0));
                for (JsonNode p : state.path("players")) {
                    for (JsonNode card : p.path("hand")) {
                        if (p.path("id").asInt() == botId && named(card.path("name"))) {
                            report(
                                    problems,
                                    reported,
                                    "spectator sees a hand card of the bot (right only if revealed to all): "
                                            + card.path("name").asText());
                        }
                    }
                }
            }
            Map<Integer, Set<String>> spectatorNames = new HashMap<>();
            names(state, spectatorNames, true);
            spectatorNames.forEach((id, names) -> {
                for (String name : names) {
                    for (int seat = 0; seat < seen.size(); seat++) {
                        if (!seen.get(seat).getOrDefault(id, Set.of()).contains(name)) {
                            report(
                                    problems,
                                    reported,
                                    "spectator saw card " + id + " as " + name + ", bot " + seat + " never did");
                        }
                    }
                }
            });
        }
        return problems;
    }

    void close() {
        pings.shutdownNow();
        try {
            client.close();
        } catch (RuntimeException e) {
            // already closed by the server
        }
    }

    /** Each problem once, however many states show it. */
    private static void report(List<String> problems, Set<String> reported, String problem) {
        if (reported.add(problem)) {
            problems.add(problem);
        }
    }

    /** The player id of a bot, from its own states. */
    private static int botPlayerId(TestClient bot) {
        for (JsonNode m : bot.ofType("state")) {
            if (m.path("state").path("youId").isInt()) {
                return m.path("state").path("youId").asInt();
            }
        }
        return -1;
    }

    /**
     * Every card id in this state with the names shown for it: the card's name and "other face: " + its other face.
     * secretOnly: only where a name can be a secret (a hand or library card, a face-down card, an other face). A card
     * in a public zone is public anyway, and the spectator's snapshot may be a moment newer than a bot's last state
     * (e.g. an effect card Forge creates just before the game ends), so it is not compared. Neither is a card without
     * its real id: every viewer has other numbers for those (phase 087), and hiddenCards checks that they tell nothing.
     */
    private static void names(JsonNode node, Map<Integer, Set<String>> out, boolean secretOnly) {
        if (node.isObject()
                && node.has("zone")
                && node.has("hidden")
                && node.path("id").asInt() > 0) {
            int id = node.path("id").asInt();
            String zone = node.path("zone").asText();
            boolean secretPlace = zone.equals("hand")
                    || zone.equals("library")
                    || node.path("faceDown").asBoolean();
            if (named(node.path("name")) && (secretPlace || !secretOnly)) {
                out.computeIfAbsent(id, k -> new HashSet<>())
                        .add(node.path("name").asText());
            }
            JsonNode other = node.path("otherFace").path("name");
            if (named(other)) {
                out.computeIfAbsent(id, k -> new HashSet<>()).add("other face: " + other.asText());
            }
        }
        node.forEach(n -> names(n, out, secretOnly));
    }

    private static boolean named(JsonNode name) {
        return name.isTextual() && !name.asText().isEmpty();
    }
}
