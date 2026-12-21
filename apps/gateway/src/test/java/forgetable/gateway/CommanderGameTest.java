package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * A Commander room over the wire (phase 039): a constructed deck is refused, a commander precon is taken, the AI gets
 * one of Forge's commander precons, and Forge starts a Commander game: 40 life, each commander in its owner's command
 * zone (not in the library), the commanders in the player state. A deck can have two commanders (partners).
 */
class CommanderGameTest {

    private static final String ELVES = "commander:Elven Empire [KHC] [2021]";
    private static final String LATHRIL = "Lathril, Blade of the Elves";

    private static final List<String> PARTNERS = List.of("Zndrsplt, Eye of Wisdom", "Okaun, Eye of Chaos");

    @Test
    void aCommanderPreconAgainstTheAiStartsACommanderGame() throws Exception {
        // Forge picks the AI's deck at random, so it may have one commander or two.
        int commanders = playAgainst(null).path("commanders").size();
        assertTrue(commanders == 1 || commanders == 2, commanders + " commanders");
    }

    @Test
    void aDeckWithTwoPartnersStartsWithBothInTheCommandZone() throws Exception {
        String deck = "49 Island\n49 Mountain\nCommander\n1 " + PARTNERS.get(0) + "\n1 " + PARTNERS.get(1);
        JsonNode ai = playAgainst(deck);
        assertEquals(Set.copyOf(PARTNERS), Set.copyOf(ai.path("commanders").findValuesAsText("name")), ai.toString());
    }

    /** Starts a game of the elves against the AI (aiDeck null = Forge's choice), checks both players; the AI's state. */
    private static JsonNode playAgainst(String aiDeck) throws Exception {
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
                    aiDeck,
                    "aiLevel",
                    null,
                    "mode",
                    "commander",
                    "seats",
                    null);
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
            JsonNode ai = null;
            for (JsonNode p : state.path("players")) {
                assertEquals(40, p.path("life").asInt(), p.toString());
                // 100 cards: the commander (or two partners) in the command zone, the rest library and hand.
                JsonNode commanders = p.path("commanders");
                assertEquals(
                        100 - commanders.size(),
                        p.path("librarySize").asInt() + p.path("handSize").asInt(),
                        p.toString());
                assertEquals(0, p.path("commanderDamage").size());
                List<String> commandZone = p.path("command").findValuesAsText("name");
                for (JsonNode commander : commanders) {
                    assertEquals(0, commander.path("casts").asInt(), p.toString());
                    assertTrue(commandZone.contains(commander.path("name").asText()), p.toString());
                }
                if (p.path("id").asInt() == youId) {
                    assertEquals(List.of(LATHRIL), commanders.findValuesAsText("name"));
                } else {
                    ai = p;
                }
            }
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.close();
            return ai;
        } finally {
            server.stop();
        }
    }
}
