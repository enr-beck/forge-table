package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Forge's puzzles (phase 053): the list, and a puzzle game that starts from Forge's puzzle state with its goal card.
 * The bot does nothing, so Forge's turn limit makes it lose: the goal is enforced by Forge, not by the gateway.
 */
class PuzzleGameTest {

    @Test
    void listsForgesPuzzlesWithoutHumanControlAndBrokenOnes() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        try {
            bot.msg("type", "getPuzzles");
            JsonNode puzzles =
                    bot.await("puzzles", m -> true, Duration.ofSeconds(20)).path("puzzles");
            List<String> ids = new ArrayList<>();
            puzzles.forEach(p -> ids.add(p.path("id").asText()));
            assertTrue(ids.size() > 300, "Forge 2.0.16 has 377 puzzles: " + ids.size());
            assertTrue(ids.contains("INQ01"));
            assertFalse(ids.contains("MTGP_08"), "HumanControl puzzles are left out");
            assertFalse(ids.contains("PS_ELD4"), "puzzles whose board Forge cannot set up are left out");
            JsonNode inq = puzzles.get(ids.indexOf("INQ01"));
            assertEquals("Inquest Gamer - Dead Man's Hand #01", inq.path("name").asText());
            assertEquals("Rare", inq.path("difficulty").asText());
            assertEquals("Play the Specified Permanent", inq.path("goal").asText());
            assertEquals(1, inq.path("turns").asInt());
            assertTrue(inq.path("description").asText().contains("\nYou know"), "Forge's \\n becomes a line break");

            bot.msg("type", "startPuzzle", "playerName", "Bot", "puzzleId", "PS_ELD4");
            assertEquals(
                    "bad_puzzle",
                    bot.await("error", m -> true, Duration.ofSeconds(10))
                            .path("code")
                            .asText());
        } finally {
            bot.close();
            server.stop();
        }
    }

    @Test
    void aPuzzleStartsFromForgesStateAndForgeEnforcesItsTurnLimit() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        bot.autoPlay = true; // passes every priority and answers questions with the first option
        try {
            bot.msg("type", "startPuzzle", "playerName", "Bot", "puzzleId", "INQ01");
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            JsonNode room = bot.await("room", m -> true, Duration.ofSeconds(10));
            assertEquals("INQ01", room.path("puzzle").path("id").asText());
            assertEquals("Puzzle (AI)", room.path("seats").get(1).path("name").asText());

            JsonNode state = bot.await(
                            "state",
                            m -> m.path("state").path("players").size() == 2
                                    && hasCard(you(m.path("state")), "command", "Puzzle Goal"),
                            Duration.ofSeconds(30))
                    .path("state");
            JsonNode you = you(state);
            assertEquals("Bot", you.path("name").asText());
            assertTrue(hasCard(you, "hand", "Broodstar"), "the puzzle's hand: " + you.path("hand"));
            assertTrue(hasCard(you, "battlefield", "City of Traitors"));

            // Turn 1 is the bot's; at its cleanup step Forge's goal card makes it lose.
            JsonNode over = bot.await("gameOver", m -> true, Duration.ofSeconds(60));
            assertEquals("Puzzle (AI)", over.path("winner").asText());
        } finally {
            bot.close();
            server.stop();
        }
    }

    /**
     * The tutorial (phase 080): Forge's practice game is not in the list, but starts like a puzzle. The client's notes
     * (apps/web/src/tutorial/steps.ts) name these cards and the opponent's 5 life, so a new Forge version that changes
     * the practice game shows up here.
     */
    @Test
    void theTutorialStartsForgesPracticeGame() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        try {
            bot.msg("type", "getPuzzles");
            for (JsonNode p :
                    bot.await("puzzles", m -> true, Duration.ofSeconds(20)).path("puzzles")) {
                assertFalse("HowToPlay".equals(p.path("id").asText()), "the practice game is not a puzzle to solve");
            }
            bot.msg("type", "startPuzzle", "playerName", "Bot", "puzzleId", "HowToPlay");
            JsonNode room = bot.await("room", m -> true, Duration.ofSeconds(10));
            assertEquals("HowToPlay", room.path("puzzle").path("id").asText());
            assertEquals("Tutorial (AI)", room.path("seats").get(1).path("name").asText());

            JsonNode state = bot.await(
                            "state",
                            m -> m.path("state").path("players").size() == 2
                                    && hasCard(you(m.path("state")), "hand", "Raging Goblin"),
                            Duration.ofSeconds(30))
                    .path("state");
            JsonNode you = you(state);
            assertEquals(20, you.path("life").asInt());
            assertEquals(4, you.path("hand").size(), you.path("hand").toString());
            assertTrue(hasCard(you, "hand", "Mountain"));
            assertTrue(hasCard(you, "battlefield", "Hill Giant"));
            assertFalse(hasCard(you, "command", "Puzzle Goal"), "Forge hides the goal of its practice game");
            JsonNode opponent = player(state, "Tutorial (AI)");
            assertEquals(5, opponent.path("life").asInt());
            assertTrue(hasCard(opponent, "battlefield", "Goblin Brigand"));
        } finally {
            bot.close();
            server.stop();
        }
    }

    /**
     * A spectator of a puzzle (phases 051, 053): the room starts at once, so the spectator always comes in late. It
     * sees the board and Forge's goal card, never the puzzle's hand or library (INQ01's description tells its top
     * cards, but the cards themselves stay hidden), and the same end of the game.
     */
    @Test
    void aSpectatorSeesThePuzzleBoardButNotTheHandOrLibrary() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        FuzzSpectator watcher = null;
        try {
            bot.msg("type", "startPuzzle", "playerName", "Bot", "puzzleId", "INQ01");
            String code = bot.await("joined", m -> true, Duration.ofSeconds(10))
                    .path("roomCode")
                    .asText();
            watcher = FuzzSpectator.watch(port, code);
            JsonNode seen = watcher.client
                    .await(
                            "state",
                            m -> hasCard(player(m.path("state"), "Bot"), "command", "Puzzle Goal"),
                            Duration.ofSeconds(30))
                    .path("state");
            JsonNode botSeen = player(seen, "Bot");
            assertTrue(hasCard(botSeen, "battlefield", "City of Traitors"), botSeen.toString());
            assertEquals(0, botSeen.path("hand").size(), botSeen.toString());
            assertEquals(4, botSeen.path("handSize").asInt(), botSeen.toString());
            bot.resume(); // only now: the spectator sees the start before the bot passes through its turn

            JsonNode over = bot.await("gameOver", m -> true, Duration.ofSeconds(60));
            assertEquals(
                    List.of(),
                    watcher.problems(List.of(bot), over.path("winner").asText("")));
            // No hand card (FuzzSpectator.problems) and no library card: card names only, as the puzzle's description
            // (room, goal card) names the top cards on purpose. Broodstar may be public: Teferi's Imp phases out in
            // the upkeep and the bot discards the first card.
            java.util.Set<String> names = new java.util.TreeSet<>();
            for (JsonNode m : watcher.client.ofType("state")) {
                MessageChecks.cardNames(m.path("state"), names);
            }
            for (String secret : List.of("Ancient Tomb", "Channel", "Welding Jar")) {
                assertFalse(names.contains(secret), "the spectator saw " + secret + ": " + names);
            }
            assertTrue(names.contains("Teferi's Imp"), names.toString());
        } finally {
            if (watcher != null) {
                watcher.close();
            }
            bot.close();
            server.stop();
        }
    }

    private static JsonNode player(JsonNode state, String name) {
        for (JsonNode p : state.path("players")) {
            if (name.equals(p.path("name").asText())) {
                return p;
            }
        }
        return TestClient.JSON.createObjectNode();
    }

    private static JsonNode you(JsonNode state) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                return p;
            }
        }
        throw new AssertionError("no own player in " + state);
    }

    private static boolean hasCard(JsonNode player, String zone, String name) {
        for (JsonNode c : player.path(zone)) {
            if (name.equals(c.path("name").asText())) {
                return true;
            }
        }
        return false;
    }
}
