package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/**
 * Forge's preconstructed decks over the wire (phase 033): the client fetches the list and two deck texts, plays one
 * precon against the AI with another, and the game starts. Commander precons: CommanderGameTest (phase 039).
 */
class PreconGameTest {

    @Test
    void aPreconAgainstAnAiWithAnotherPreconStartsAGame() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        try {
            TestClient bot = TestClient.connect(port);
            bot.msg("type", "getPrecons");
            JsonNode list = bot.await("precons", m -> true, Duration.ofSeconds(60));
            assertTrue(
                    list.path("decks").size() > 600,
                    "precons: " + list.path("decks").size());

            bot.msg("type", "getPreconDeck", "id", "quest:Grave Power");
            String mine = bot.await(
                            "preconDeck",
                            m -> m.path("id").asText().equals("quest:Grave Power"),
                            Duration.ofSeconds(10))
                    .path("deck")
                    .asText();
            // The first other 60-card constructed precon of the list for the AI.
            String other = null;
            for (JsonNode p : list.path("decks")) {
                if (!p.path("commander").asBoolean()
                        && p.path("cards").asInt() == 60
                        && !p.path("id").asText().equals("quest:Grave Power")) {
                    other = p.path("id").asText();
                    break;
                }
            }
            String otherId = other;
            bot.msg("type", "getPreconDeck", "id", otherId);
            String ai = bot.await("preconDeck", m -> m.path("id").asText().equals(otherId), Duration.ofSeconds(10))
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
                    ai,
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", mine);
            JsonNode result = bot.await("deckResult", m -> true, Duration.ofSeconds(10));
            assertTrue(result.path("ok").asBoolean(), result.toString());
            assertEquals(60, result.path("cardCount").asInt());
            bot.msg("type", "setReady", "ready", true);

            JsonNode state = bot.await(
                    "state",
                    m -> m.path("state")
                                    .path("players")
                                    .path(1)
                                    .path("librarySize")
                                    .asInt()
                            > 0,
                    Duration.ofSeconds(60));
            // Each library holds its precon minus the opening hand.
            int libraries = 0;
            for (JsonNode p : state.path("state").path("players")) {
                libraries += p.path("librarySize").asInt() + p.path("handSize").asInt();
            }
            assertEquals(120, libraries, state.toString());
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.close();
        } finally {
            server.stop();
        }
    }
}
