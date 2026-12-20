package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/**
 * A Commander room over the wire (phase 039): a constructed deck is refused, a commander precon is taken, the AI gets
 * one of Forge's commander precons, and Forge starts a Commander game: 40 life, each commander in its owner's command
 * zone (not in the library), the commanders in the player state.
 */
class CommanderGameTest {

    private static final String ELVES = "commander:Elven Empire [KHC] [2021]";
    private static final String LATHRIL = "Lathril, Blade of the Elves";

    @Test
    void aCommanderPreconAgainstTheAiStartsACommanderGame() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        try {
            TestClient bot = TestClient.connect(port);
            bot.msg("type", "getPreconDeck", "id", ELVES);
            String elves = bot.await("preconDeck", m -> m.path("id").asText().equals(ELVES), Duration.ofSeconds(60))
                    .path("deck")
                    .asText();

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
                    "commander");
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            JsonNode room = bot.await("room", m -> true, Duration.ofSeconds(10));
            assertEquals("commander", room.path("mode").asText());

            bot.msg("type", "setDeck", "deck", "60 Forest");
            JsonNode refused = bot.await("deckResult", m -> true, Duration.ofSeconds(10));
            assertFalse(refused.path("ok").asBoolean(), refused.toString());

            bot.msg("type", "setDeck", "deck", elves);
            bot.await("deckResult", m -> bot.ofType("deckResult").size() >= 2, Duration.ofSeconds(10));
            JsonNode result = bot.ofType("deckResult").get(1);
            assertTrue(result.path("ok").asBoolean(), result.toString());
            assertEquals(100, result.path("cardCount").asInt());
            bot.msg("type", "setReady", "ready", true);

            JsonNode state = bot.await(
                            "state",
                            m -> m.path("state")
                                            .path("players")
                                            .path(1)
                                            .path("librarySize")
                                            .asInt()
                                    > 0,
                            Duration.ofSeconds(60))
                    .path("state");
            int youId = state.path("youId").asInt();
            for (JsonNode p : state.path("players")) {
                assertEquals(40, p.path("life").asInt(), p.toString());
                // 100 cards: the commander starts in the command zone, the other 99 are library and hand.
                assertEquals(
                        99, p.path("librarySize").asInt() + p.path("handSize").asInt(), p.toString());
                assertEquals(1, p.path("commanders").size(), p.toString());
                assertEquals(0, p.path("commanders").path(0).path("casts").asInt());
                assertEquals(0, p.path("commanderDamage").size());
                String commander = p.path("commanders").path(0).path("name").asText();
                assertTrue(p.path("command").findValuesAsText("name").contains(commander), p.toString());
                if (p.path("id").asInt() == youId) {
                    assertEquals(LATHRIL, commander);
                }
            }
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.close();
        } finally {
            server.stop();
        }
    }
}
