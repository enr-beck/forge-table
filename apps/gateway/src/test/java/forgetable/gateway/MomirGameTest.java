package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Momir Basic and MoJhoSto over the wire (phase 071): Forge builds every deck and puts the avatars into the command
 * zone, where the player uses them like any other card.
 */
class MomirGameTest {

    private static final String MOMIR = "Momir Vig, Simic Visionary Avatar";
    private static final String JHOIRA = "Jhoira of the Ghitu Avatar";
    private static final String STONEHEWER = "Stonehewer Giant Avatar";

    @Test
    void momirBasicStartsWithSixtyLandsAndTheAvatar() throws Exception {
        assertStart(firstState("momirBasic", null), 2, 24, List.of(MOMIR));
    }

    @Test
    void moJhoStoWithThreePlayersStartsWithThreeAvatars() throws Exception {
        assertStart(firstState("moJhoSto", 3), 3, 19, List.of(MOMIR, JHOIRA, STONEHEWER));
    }

    /** X = 3 and a discarded land make a token of some creature with mana value 3; which one is Forge's draw. */
    @Test
    void theAvatarMakesARandomCreatureWithThatManaValue() throws Exception {
        try (Scenario s = Scenario.startFixedDeck("momir", "momirBasic")) {
            int avatar = s.card(MOMIR);
            int plains = s.card("Plains");
            s.click(avatar);
            JsonNode x = s.awaitRequest("choose");
            s.choose(x, Scenario.option(x, "3"));
            s.await(
                    "buttons",
                    m -> m.path("autoPay").asBoolean() && m.path("okEnabled").asBoolean());
            s.ok();
            s.await("selection", m -> Scenario.offers(m, plains));
            s.click(plains);
            s.await("buttons", m -> m.path("okEnabled").asBoolean());
            // From here the bot plays by itself: the creature may ask something as it enters.
            s.act("{\"kind\":\"ok\"}");
            s.bot.resume();
            JsonNode state = s.bot.await("state", m -> !tokens(m.path("state")).isEmpty(), Duration.ofSeconds(30))
                    .path("state");
            assertEquals(1, Scenario.untapped(player(state), "Forest"), "X = 3 taps three of four Forests");
            assertEquals(List.of("Plains"), Scenario.names(player(state), "graveyard"));
            s.assertNoCrash();
        }
    }

    private static JsonNode player(JsonNode state) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                return p;
            }
        }
        throw new AssertionError("no own player in " + state);
    }

    /** What lies on the bot's battlefield besides the scenario's own cards. */
    private static List<String> tokens(JsonNode state) {
        return Scenario.names(player(state), "battlefield").stream()
                .filter(name -> !name.equals("Forest") && !name.equals("Glorious Anthem"))
                .toList();
    }

    private static void assertStart(JsonNode state, int players, int life, List<String> avatars) {
        assertEquals(players, state.path("players").size());
        for (JsonNode p : state.path("players")) {
            assertEquals(life, p.path("life").asInt(), p.toString());
            assertEquals(60, p.path("librarySize").asInt() + p.path("handSize").asInt(), p.toString());
            List<String> command = p.path("command").findValuesAsText("name");
            assertTrue(command.containsAll(avatars), command.toString());
            assertEquals(avatars.size(), command.size(), command.toString());
        }
    }

    /** A room of the mode against the AI; the deck sent is not used. The first full state. */
    private static JsonNode firstState(String mode, Integer seats) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        try {
            TestClient bot = TestClient.connect(port);
            bot.send("{\"type\":\"createRoom\",\"playerName\":\"Bot\",\"opponent\":\"ai\",\"aiDeck\":null,"
                    + "\"aiLevel\":null,\"mode\":\"" + mode + "\",\"seats\":" + seats + "}");
            bot.await("joined", m -> true, Duration.ofSeconds(30));
            assertEquals(
                    mode,
                    bot.await("room", m -> true, Duration.ofSeconds(10))
                            .path("mode")
                            .asText());
            bot.msg("type", "setDeck", "deck", "1 Mountain");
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
