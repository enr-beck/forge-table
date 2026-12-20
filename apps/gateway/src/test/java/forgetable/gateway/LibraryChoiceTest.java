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
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 022: cards chosen from the library. They are not part of the state, so the selection brings them along
 * (shownCards); a click on one of them reaches Forge, and the spell resolves.
 */
@ExtendWith(TestSeed.class)
class LibraryChoiceTest {

    private static final Duration WAIT = Duration.ofSeconds(20);

    @Test
    void oneOfTheTopTwoCards() throws Exception {
        play("30 Island\n30 Sleight of Hand\n", "Sleight of Hand", bot -> {
            JsonNode selection = shown(bot, 0);
            List<Integer> offered = ids(selection.path("shownCards"));
            assertEquals(2, offered.size(), "the top two cards: " + selection);

            // Other cards stay out of reach: the gateway knows no card with this id for this player.
            int other = offered.get(0) + 1;
            while (offered.contains(other) || ids(ownCards(bot)).contains(other)) {
                other++;
            }
            int errors = bot.ofType("error").size();
            click(bot, other);
            bot.await("error", m -> bot.ofType("error").size() > errors, WAIT);
            assertEquals(
                    "unknown_card", bot.ofType("error").get(errors).path("code").asText());

            click(bot, offered.get(1));
            awaitInHand(bot, offered.get(1));
            assertFalse(ids(own(bot, "hand")).contains(offered.get(0)), "only the chosen card");
        });
    }

    /** More than one card: the first one is marked as chosen and stays in view until the second is picked. */
    @Test
    void twoOfTheTopFiveCards() throws Exception {
        play("30 Island\n30 Stock Up\n", "Stock Up", bot -> {
            List<Integer> offered = ids(shown(bot, 0).path("shownCards"));
            assertEquals(5, offered.size(), "the top five cards");
            click(bot, offered.get(0));
            JsonNode marked = shown(bot, 1);
            assertEquals(offered, ids(marked.path("shownCards")));
            assertEquals(List.of(offered.get(0)), ids(marked.path("chosen")));
            click(bot, offered.get(3));
            // Then Forge asks for the order of the other three on the bottom.
            JsonNode order = bot.await(
                    "request",
                    m -> "order".equals(m.path("request").path("kind").asText()),
                    WAIT);
            assertFalse(
                    order.path("request").path("simultaneousAbilities").asBoolean(), "no trigger order (phase 046)");
            bot.send("{\"type\":\"reply\",\"requestId\":"
                    + order.path("requestId").asInt() + ",\"value\":{\"kind\":\"indices\",\"indices\":[0,1,2]}}");
            awaitInHand(bot, offered.get(0));
            awaitInHand(bot, offered.get(3));
        });
    }

    /** A search: only the cards Forge offers (the basic lands), not the rest of the library. */
    @Test
    void searchTheWholeLibrary() throws Exception {
        play("30 Forest\n30 Lay of the Land\n", "Lay of the Land", bot -> {
            JsonNode cards = shown(bot, 0).path("shownCards");
            assertTrue(cards.size() > 2, "the basic lands of the library: " + cards);
            for (JsonNode card : cards) {
                assertEquals("Forest", card.path("name").asText(), "not offered by Forge: " + card);
            }
            int forest = cards.get(0).path("id").asInt();
            click(bot, forest);
            awaitInHand(bot, forest);
        });
    }

    private interface Scene {
        void run(TestClient bot) throws Exception;
    }

    /** Vs AI: the bot plays on until Forge asks for the choice of this spell, then the scene takes over. */
    private static void play(String deck, String spell, Scene scene) throws Exception {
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
            bot.await("joined", m -> true, WAIT);
            bot.msg("type", "setDeck", "deck", deck);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), WAIT);
            bot.autoPlay = true;
            bot.playCards = true;
            bot.holdAtPrompt = text -> isChoice(text, spell);
            bot.msg("type", "setReady", "ready", true);
            scene.run(bot);

            // The choice is over: nothing of the library is left in the selection, and the spell has resolved.
            bot.await(
                    "state",
                    m -> m == lastState(bot) && m.path("state").path("stack").isEmpty(),
                    WAIT);
            Thread.sleep(300);
            List<JsonNode> selections = bot.ofType("selection");
            assertTrue(selections.get(selections.size() - 1).path("shownCards").isEmpty(), "still shown");
            boolean inGraveyard = false;
            for (JsonNode card : own(bot, "graveyard")) {
                inGraveyard |= spell.equals(card.path("name").asText());
            }
            assertTrue(inGraveyard, spell + " did not resolve");
        } catch (AssertionError e) {
            System.err.println("LIBRARY CHOICE failed: " + e.getMessage());
            synchronized (bot.received) {
                int size = bot.received.size();
                for (JsonNode m : bot.received.subList(Math.max(0, size - 25), size)) {
                    String line = m.toString();
                    System.err.println("  " + line.substring(0, Math.min(line.length(), 400)));
                }
            }
            throw e;
        } finally {
            bot.close();
            server.stop();
        }
    }

    /** Forge's prompt while the spell resolves, not the one for paying its mana. */
    static boolean isChoice(String text, String spell) {
        return text.contains(spell) && text.matches("(?is).*(choose|select|search).*") && !text.contains("Pay Mana");
    }

    /** The selection with shown cards and this many chosen ones. */
    private static JsonNode shown(TestClient bot, int chosen) throws InterruptedException {
        return bot.await(
                "selection",
                m -> !m.path("shownCards").isEmpty() && m.path("chosen").size() == chosen,
                WAIT);
    }

    private static void click(TestClient bot, int cardId) throws InterruptedException {
        Thread.sleep(300); // like a person: not before Forge has put up its prompt
        bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + cardId + "}}");
    }

    private static void awaitInHand(TestClient bot, int cardId) throws InterruptedException {
        bot.await("state", m -> ids(own(m, "hand")).contains(cardId), WAIT);
    }

    private static JsonNode lastState(TestClient bot) {
        List<JsonNode> states = bot.ofType("state");
        return states.get(states.size() - 1);
    }

    private static JsonNode own(TestClient bot, String zone) {
        return own(lastState(bot), zone);
    }

    private static JsonNode own(JsonNode stateMessage, String zone) {
        JsonNode state = stateMessage.path("state");
        for (JsonNode p : state.path("players")) {
            if (p.path("id").equals(state.path("youId"))) {
                return p.path(zone);
            }
        }
        return TestClient.JSON.createArrayNode();
    }

    /** Everything of the bot's own that the state shows. */
    private static List<JsonNode> ownCards(TestClient bot) {
        List<JsonNode> out = new ArrayList<>();
        for (String zone : List.of("hand", "battlefield", "graveyard", "exile", "command")) {
            own(bot, zone).forEach(out::add);
        }
        return out;
    }

    static List<Integer> ids(Iterable<JsonNode> objects) {
        List<Integer> out = new ArrayList<>();
        objects.forEach(o -> out.add(o.path("id").asInt()));
        return out;
    }
}
