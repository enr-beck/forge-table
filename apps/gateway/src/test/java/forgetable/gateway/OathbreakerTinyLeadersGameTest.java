package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Oathbreaker and Tiny Leaders rooms over the wire (phase 043): the player's deck is taken, the AI gets a deck Forge
 * builds around a random commander of the format, and Forge starts its game: Oathbreaker with 20 life and the
 * oathbreaker plus the signature spell in the command zone, Tiny Leaders with 25 life and 50-card decks. Neither
 * counts commander damage (Forge's rules for both).
 */
class OathbreakerTinyLeadersGameTest {

    private static final String CHANDRA = "Chandra, Torch of Defiance";
    private static final String BOLT = "Lightning Bolt";
    private static final String KRENKO = "Krenko, Tin Street Kingpin";

    @Test
    void anOathbreakerDeckAgainstTheAiStartsAnOathbreakerGame() throws Exception {
        JsonNode state =
                startGame("oathbreaker", "58 Mountain\nCommander\n1 " + CHANDRA + "\nSignature Spell\n1 " + BOLT, 60);
        int youId = state.path("youId").asInt();
        for (JsonNode p : state.path("players")) {
            assertEquals(20, p.path("life").asInt(), p.toString());
            // Forge treats the oathbreaker and the signature spell as the player's two commanders.
            assertEquals(2, p.path("commanders").size(), p.toString());
            assertEquals(58, p.path("librarySize").asInt() + p.path("handSize").asInt(), p.toString());
            assertEquals(0, p.path("commanderDamage").size());
            if (p.path("id").asInt() == youId) {
                assertTrue(
                        p.path("command").findValuesAsText("name").containsAll(List.of(CHANDRA, BOLT)), p.toString());
            }
        }
    }

    @Test
    void aTinyLeadersDeckAgainstTheAiStartsATinyLeadersGame() throws Exception {
        JsonNode state = startGame("tinyLeaders", "49 Mountain\nCommander\n1 " + KRENKO, 50);
        int youId = state.path("youId").asInt();
        for (JsonNode p : state.path("players")) {
            assertEquals(25, p.path("life").asInt(), p.toString());
            int commanders = p.path("commanders").size();
            assertTrue(commanders >= 1, p.toString());
            assertEquals(
                    50 - commanders,
                    p.path("librarySize").asInt() + p.path("handSize").asInt(),
                    p.toString());
            assertEquals(0, p.path("commanderDamage").size());
            if (p.path("id").asInt() == youId) {
                assertEquals(KRENKO, p.path("commanders").path(0).path("name").asText());
                assertTrue(p.path("command").findValuesAsText("name").contains(KRENKO), p.toString());
            }
        }
    }

    /** Creates a room of the mode against the AI with Forge's default AI deck, plays the deck; the first full state. */
    private static JsonNode startGame(String mode, String deck, int cardCount) throws Exception {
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
                    mode,
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(30));
            JsonNode room = bot.await("room", m -> true, Duration.ofSeconds(10));
            assertEquals(mode, room.path("mode").asText());

            bot.msg("type", "setDeck", "deck", deck);
            JsonNode result = bot.await("deckResult", m -> true, Duration.ofSeconds(10));
            assertTrue(result.path("ok").asBoolean(), result.toString());
            assertEquals(cardCount, result.path("cardCount").asInt());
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
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.close();
            return state;
        } finally {
            server.stop();
        }
    }
}
