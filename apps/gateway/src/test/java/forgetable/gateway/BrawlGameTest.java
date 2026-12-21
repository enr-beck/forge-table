package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/**
 * A Brawl room over the wire (phase 040): a constructed deck is refused, a Brawl deck is taken, the AI gets a deck
 * Forge builds around a random Brawl commander, and Forge starts a Brawl game: 25 life with two players, each
 * commander in its owner's command zone, 100 cards per deck.
 */
class BrawlGameTest {

    private static final String KRENKO = "Krenko, Tin Street Kingpin";

    @Test
    void aBrawlDeckAgainstTheAiStartsABrawlGame() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        try {
            TestClient bot = TestClient.connect(port);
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
                    "brawl",
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(30));
            JsonNode room = bot.await("room", m -> true, Duration.ofSeconds(10));
            assertEquals("brawl", room.path("mode").asText());

            bot.msg("type", "setDeck", "deck", "60 Forest");
            JsonNode refused = bot.await("deckResult", m -> true, Duration.ofSeconds(10));
            assertFalse(refused.path("ok").asBoolean(), refused.toString());

            bot.msg("type", "setDeck", "deck", "99 Mountain\nCommander\n1 " + KRENKO);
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
                assertEquals(25, p.path("life").asInt(), p.toString());
                // 100 cards: the commander (or two partners) in the command zone, the rest library and hand.
                int commanders = p.path("commanders").size();
                assertTrue(commanders >= 1, p.toString());
                assertEquals(
                        100 - commanders,
                        p.path("librarySize").asInt() + p.path("handSize").asInt(),
                        p.toString());
                assertEquals(0, p.path("commanderDamage").size());
                String commander = p.path("commanders").path(0).path("name").asText();
                assertTrue(p.path("command").findValuesAsText("name").contains(commander), p.toString());
                if (p.path("id").asInt() == youId) {
                    assertEquals(KRENKO, commander);
                }
            }
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.close();
        } finally {
            server.stop();
        }
    }
}
