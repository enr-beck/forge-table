package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * setPhaseStops and passUntilEndOfTurn are forwarded to Forge's yield system (YieldUpdate.SkipPhase,
 * SetAutoPassUntilEndOfTurn). Checked from Forge's own priority prompts ("Priority: Bot / Turn: 3 (AI) /
 * Phase: … / Stack: Empty"): with stops only in the own main phases, Forge must not stop anywhere else
 * while the stack is empty, except after blockers are declared (kept for combat tricks, ScenarioBlockersStopTest).
 */
@ExtendWith(TestSeed.class)
class PhaseStopsTest {

    private static final Pattern PRIORITY =
            Pattern.compile("Priority: Bot\\s+Turn: (\\d+) \\(([^\\n]+)\\)\\s+Phase: ([^\\n]+)\\s+Stack: Empty");

    /** One priority prompt with an empty stack: turn number, whose turn, phase text. */
    private record Stop(int turn, String turnOwner, String phase) {}

    @Test
    void forgeStopsOnlyInTheChosenPhases() throws Exception {
        List<Stop> stops = play(false);
        List<Stop> checked = stops.stream()
                .filter(s -> s.turn() >= 3 && !s.phase().startsWith("Declare Blockers"))
                .toList();
        assertTrue(checked.stream().anyMatch(s -> s.turnOwner().equals("Bot")), "bot had its own turns: " + stops);
        for (Stop s : checked) {
            assertEquals("Bot", s.turnOwner(), "no stop in the AI's turn with an empty stack: " + s);
            assertTrue(s.phase().startsWith("Main phase"), "own turn stops only in main phases: " + s);
        }
    }

    @Test
    void passUntilEndOfTurnSkipsTheRestOfTheTurn() throws Exception {
        List<Stop> stops = play(true);
        // The bot asks for "end of turn" at its first main phase stop from turn 3 on: no later stop in that turn.
        Stop first = stops.stream()
                .filter(s -> s.turn() >= 3 && s.turnOwner().equals("Bot"))
                .findFirst()
                .orElseThrow();
        long laterInSameTurn = stops.stream()
                .filter(s -> s.turn() == first.turn() && !s.phase().startsWith("Declare Blockers"))
                .count();
        assertEquals(1, laterInSameTurn, "only the stop where the bot passed until end of turn: " + stops);
    }

    /**
     * Stops that arrive while Forge already waits at a phase they skip (backlog: "first upkeep can still
     * stop") end that wait: Forge's applyYieldUpdate passes priority itself, the bot sends no OK.
     */
    @Test
    void stopsThatArriveLateEndTheWaitingPrompt() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        try {
            bot.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    null,
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", GameHarness.deck("backup/red-aggro.txt"));
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            // No stops sent yet: Forge stops everywhere. Hold at the first priority prompt outside a main phase.
            bot.holdAtPrompt = text -> {
                Matcher p = PRIORITY.matcher(text);
                return p.find() && !p.group(3).startsWith("Main phase");
            };
            bot.autoPlay = true;
            bot.msg("type", "setReady", "ready", true);
            long until = System.nanoTime() + GameHarness.timeout().toNanos();
            while (bot.autoPlay && System.nanoTime() < until) {
                Thread.sleep(20);
            }
            assertTrue(!bot.autoPlay, "never stopped outside a main phase");
            int seen = bot.received.size();
            String held = lastPrompt(bot);
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"setPhaseStops\","
                    + "\"ownTurn\":[\"MAIN1\",\"MAIN2\"],\"opponentTurn\":[]}}");
            // Without an OK from the bot, Forge moves on to the next prompt.
            long deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
            while (!promptAfter(bot, seen, held) && System.nanoTime() < deadline) {
                Thread.sleep(20);
            }
            synchronized (bot.received) {
                assertTrue(
                        promptAfter(bot, seen, held),
                        "Forge kept waiting: " + bot.received.subList(seen, bot.received.size()));
                List<JsonNode> after = bot.received.subList(seen, bot.received.size());
                assertTrue(
                        after.stream()
                                .noneMatch(m -> m.path("type").asText().equals("_sent")
                                        && m.path("json").asText().contains("\"ok\"")),
                        "the bot sent no OK: " + after);
            }
        } finally {
            bot.close();
            server.stop();
        }
    }

    /** True once another prompt than the held one has arrived after the first {@code from} messages. */
    private static boolean promptAfter(TestClient bot, int from, String held) {
        synchronized (bot.received) {
            return bot.received.subList(from, bot.received.size()).stream()
                    .anyMatch(m -> m.path("type").asText().equals("prompt")
                            && !m.path("text").asText().equals(held));
        }
    }

    /** Names of the players the state marks as having priority. */
    static List<String> withPriority(JsonNode state) {
        List<String> names = new ArrayList<>();
        for (JsonNode player : state.path("players")) {
            if (player.path("hasPriority").asBoolean()) {
                names.add(player.path("name").asText());
            }
        }
        return names;
    }

    private static String lastPrompt(TestClient bot) {
        synchronized (bot.received) {
            for (int i = bot.received.size() - 1; i >= 0; i--) {
                if (bot.received.get(i).path("type").asText().equals("prompt")) {
                    return bot.received.get(i).path("text").asText();
                }
            }
        }
        return "";
    }

    /** Plays vs the AI (passive bot: OK on every prompt) until turn 8, returns the empty-stack priority stops. */
    private static List<Stop> play(boolean passTurn) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        try {
            bot.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    null,
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", GameHarness.deck("backup/red-aggro.txt"));
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.autoPlay = true;
            if (passTurn) {
                // hold at the first own main phase stop from turn 3 on, then pass until end of turn
                bot.holdAtPrompt = text -> {
                    Matcher p = PRIORITY.matcher(text);
                    return p.find()
                            && Integer.parseInt(p.group(1)) >= 3
                            && p.group(2).equals("Bot");
                };
            }
            bot.msg("type", "setReady", "ready", true);
            bot.await("state", m -> true, Duration.ofSeconds(30));
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"setPhaseStops\","
                    + "\"ownTurn\":[\"MAIN1\",\"MAIN2\"],\"opponentTurn\":[]}}");
            if (passTurn) {
                long until = System.nanoTime() + GameHarness.timeout().toNanos();
                while (bot.autoPlay && System.nanoTime() < until) {
                    Thread.sleep(20);
                }
                assertTrue(!bot.autoPlay, "never reached an own main phase stop from turn 3 on");
                bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"passUntilEndOfTurn\"}}");
                bot.autoPlay = true;
            }
            bot.await(
                    "state",
                    m -> m.path("state").path("turn").asInt() >= 8
                            || m.path("state").path("gameOver").asBoolean(),
                    GameHarness.timeout());
        } finally {
            bot.close();
            server.stop();
            synchronized (bot.received) {
                Files.writeString(
                        Path.of("target", "phase-stops-" + (passTurn ? "pass" : "stops") + "-transcript.jsonl"),
                        bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
            }
        }
        List<Stop> stops = new ArrayList<>();
        synchronized (bot.received) {
            JsonNode state = null;
            for (JsonNode m : bot.received) {
                if ("state".equals(m.path("type").asText())) {
                    state = m.path("state");
                }
                if ("prompt".equals(m.path("type").asText())) {
                    String text = m.path("text").asText();
                    assertEquals(
                            text.startsWith("Priority: "), m.path("priority").asBoolean(), "priority prompt: " + m);
                    Matcher p = PRIORITY.matcher(text);
                    if (p.find()) {
                        // In turn 1 the stops may arrive while Forge asks: it passes by itself, the text comes late.
                        if (Integer.parseInt(p.group(1)) >= 2) {
                            assertEquals(List.of("Bot"), withPriority(state), "marked when Forge asks: " + text);
                        }
                        stops.add(new Stop(
                                Integer.parseInt(p.group(1)),
                                p.group(2),
                                p.group(3).trim()));
                    }
                }
            }
        }
        return stops;
    }
}
