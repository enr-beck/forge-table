package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.card.Card;
import forge.game.zone.ZoneType;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 026: scry. The question lists only the looked-at cards; each one goes to the top or the bottom of the
 * library. Every test plays a real spell to the end and compares the next draw and Forge's own library.
 */
@ExtendWith(TestSeed.class)
class ScryTest {

    private static final Duration WAIT = Duration.ofSeconds(20);
    private static final String OPT = "30 Island\n30 Opt\n"; // scry 1, then draw a card
    private static final String PREORDAIN = "30 Island\n30 Preordain\n"; // scry 2, then draw a card

    @Test
    void oneCardToTheTop() throws Exception {
        play(OPT, 1, (bot, looked, before, library) -> {
            answer(bot, "[0]", "[]");
            awaitInHand(bot, looked.get(0));
            assertEquals(before.subList(1, before.size()), library.ids());
        });
    }

    @Test
    void oneCardToTheBottom() throws Exception {
        play(OPT, 1, (bot, looked, before, library) -> {
            answer(bot, "[]", "[0]");
            awaitInHand(bot, before.get(1)); // the card below it is drawn instead
            List<Integer> expected = new ArrayList<>(before.subList(2, before.size()));
            expected.add(looked.get(0));
            assertEquals(expected, library.ids());
        });
    }

    @Test
    void oneCardEachWay() throws Exception {
        play(PREORDAIN, 2, (bot, looked, before, library) -> {
            answer(bot, "[1]", "[0]");
            awaitInHand(bot, looked.get(1));
            List<Integer> expected = new ArrayList<>(before.subList(2, before.size()));
            expected.add(looked.get(0));
            assertEquals(expected, library.ids());
        });
    }

    /** The first card of "top" is the one drawn next. */
    @Test
    void bothToTheTopInAnotherOrder() throws Exception {
        play(PREORDAIN, 2, (bot, looked, before, library) -> {
            answer(bot, "[1,0]", "[]");
            awaitInHand(bot, looked.get(1));
            List<Integer> expected = new ArrayList<>(before);
            expected.remove(1); // drawn
            assertEquals(expected, library.ids());
        });
    }

    /** The last card of "bottom" is the very last one of the library. */
    @Test
    void bothToTheBottomInAnotherOrder() throws Exception {
        play(PREORDAIN, 2, (bot, looked, before, library) -> {
            answer(bot, "[]", "[1,0]");
            awaitInHand(bot, before.get(2));
            List<Integer> expected = new ArrayList<>(before.subList(3, before.size()));
            expected.add(looked.get(1));
            expected.add(looked.get(0));
            assertEquals(expected, library.ids());
        });
    }

    /** A wrong answer is refused and the question stays open. */
    @Test
    void aCardWithoutAPlaceIsRefused() throws Exception {
        play(OPT, 1, (bot, looked, before, library) -> {
            answer(bot, "[]", "[]");
            bot.await("error", m -> "invalid_reply".equals(m.path("code").asText()), WAIT);
            assertEquals(before, library.ids());
            answer(bot, "[0]", "[]");
            awaitInHand(bot, looked.get(0));
        });
    }

    /** No answer (here: the player concedes while the question is open): Forge goes on, the game ends. */
    @Test
    void withoutAnAnswerForgeGoesOn() throws Exception {
        play(OPT, 1, (bot, looked, before, library) -> {
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.await("requestCancelled", m -> true, WAIT);
            bot.await("gameOver", m -> true, WAIT);
            assertTrue(library.ids().contains(before.get(5)), "the library is still there");
        });
    }

    private interface Library {
        /** The ids of the player's library in Forge, top card first. */
        List<Integer> ids();
    }

    private interface Scene {
        /** looked = ids of the cards in the question; before = the library at the time of the question. */
        void run(TestClient bot, List<Integer> looked, List<Integer> before, Library library) throws Exception;
    }

    /** Vs AI: the bot plays until the first scry asks its question, then the scene answers it. */
    private static void play(String deck, int count, Scene scene) throws Exception {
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
            String token = bot.await("joined", m -> true, WAIT).path("token").asText();
            bot.msg("type", "setDeck", "deck", deck);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), WAIT);
            bot.autoPlay = true;
            bot.playCards = true;
            bot.holdAtRequest = "arrange";
            bot.msg("type", "setReady", "ready", true);

            JsonNode request = question(bot).path("request");
            PlayerControllerHuman human = ForgeAccess.human(server, token);
            Library library = () -> {
                List<Integer> ids = new ArrayList<>();
                for (Card c : human.getPlayer().getCardsIn(ZoneType.Library)) {
                    ids.add(c.getId());
                }
                return ids;
            };
            List<Integer> before = library.ids();
            List<Integer> looked = LibraryChoiceTest.ids(request.path("cards"));
            assertEquals(before.subList(0, count), looked, "only the top cards, the next draw first");
            assertTrue(request.path("toTop").asBoolean()
                    && request.path("toBottom").asBoolean());
            for (JsonNode card : request.path("cards")) {
                assertFalse(card.path("name").isNull(), "with its details: " + card);
            }
            scene.run(bot, looked, before, library);
        } finally {
            bot.close();
            server.stop();
        }
    }

    static JsonNode question(TestClient bot) throws InterruptedException {
        return bot.await(
                "request", m -> "arrange".equals(m.path("request").path("kind").asText()), Duration.ofSeconds(60));
    }

    /** Answers the open question; top and bottom as JSON lists of indices. */
    static void answer(TestClient bot, String top, String bottom) throws InterruptedException {
        bot.send("{\"type\":\"reply\",\"requestId\":"
                + question(bot).path("requestId").asInt() + ",\"value\":{\"kind\":\"arrangement\",\"top\":" + top
                + ",\"bottom\":" + bottom + "}}");
    }

    static void awaitInHand(TestClient bot, int cardId) throws InterruptedException {
        bot.await(
                "state",
                m -> {
                    JsonNode state = m.path("state");
                    for (JsonNode p : state.path("players")) {
                        if (p.path("id").equals(state.path("youId"))) {
                            return LibraryChoiceTest.ids(p.path("hand")).contains(cardId);
                        }
                    }
                    return false;
                },
                WAIT);
    }
}
