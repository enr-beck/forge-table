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
    void listsForgesPuzzlesWithoutHumanControlOnes() throws Exception {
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
            JsonNode inq = puzzles.get(ids.indexOf("INQ01"));
            assertEquals("Inquest Gamer - Dead Man's Hand #01", inq.path("name").asText());
            assertEquals("Rare", inq.path("difficulty").asText());
            assertEquals("Play the Specified Permanent", inq.path("goal").asText());
            assertEquals(1, inq.path("turns").asInt());
            assertTrue(inq.path("description").asText().contains("\nYou know"), "Forge's \\n becomes a line break");

            bot.msg("type", "startPuzzle", "playerName", "Bot", "puzzleId", "NOPE");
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
