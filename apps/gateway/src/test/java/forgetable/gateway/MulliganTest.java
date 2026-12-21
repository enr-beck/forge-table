package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * buttons.mulligan follows Forge's mulligan: "keep" while it asks whether to keep the hand, "bottom" while the
 * player chooses the card for the bottom of the library after a mulligan (London), then "keep" again with one card
 * fewer, and null once the hand is kept. Card clicks during "bottom" are Forge's to judge.
 */
@ExtendWith(TestSeed.class)
class MulliganTest {

    private static final String DECK = "24 Mountain\n36 Raging Goblin\n";
    private static final Duration WAIT = Duration.ofSeconds(60);

    @Test
    void reportsEveryStepOfTheMulligan() throws Exception {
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
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", DECK);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.msg("type", "setReady", "ready", true);

            JsonNode first = bot.await("buttons", m -> isStep(m, "keep") || "Play".equals(label(m)), WAIT);
            if (!isStep(first, "keep")) { // won the coin toss: play first
                assertEquals(null, first.path("mulligan").textValue(), "play or draw is no mulligan step");
                act(bot, "ok");
                bot.await("buttons", m -> isStep(m, "keep"), WAIT);
            }
            assertEquals(7, ownHand(bot).size());

            act(bot, "cancel"); // Mulligan
            JsonNode bottom = bot.await("buttons", m -> isStep(m, "bottom"), WAIT);
            assertFalse(bottom.path("question").asBoolean(), "choosing cards is no yes/no question");
            assertFalse(bottom.path("okEnabled").asBoolean(), "OK before a card is chosen");

            int card = ownHand(bot).get(0).path("id").asInt();
            bot.received.clear();
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + card + "}}");
            bot.await("buttons", m -> isStep(m, "bottom") && m.path("okEnabled").asBoolean(), WAIT);
            act(bot, "ok");
            bot.await("buttons", m -> isStep(m, "keep"), WAIT);
            assertEquals(6, ownHand(bot).size(), "one card went to the bottom");

            act(bot, "ok"); // Keep
            JsonNode after = bot.await("buttons", m -> !"Keep".equals(label(m)), WAIT);
            assertEquals(null, after.path("mulligan").textValue(), "still marked after Keep: " + after);
            assertTrue(bot.ofType("buttons").stream().noneMatch(m -> isStep(m, "keep")), "asked again after Keep");
        } finally {
            bot.close();
            server.stop();
        }
    }

    private static boolean isStep(JsonNode buttons, String step) {
        return step.equals(buttons.path("mulligan").textValue());
    }

    private static String label(JsonNode buttons) {
        return buttons.path("okLabel").asText();
    }

    /** Clears what was received, then sends the button action, so the next await sees only the answer. */
    private static void act(TestClient bot, String kind) {
        bot.received.clear();
        bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"" + kind + "\"}}");
    }

    /** The bot's own hand in the last state it received (states may come before or after the buttons). */
    private static JsonNode ownHand(TestClient bot) throws InterruptedException {
        Thread.sleep(300);
        JsonNode state = null;
        for (JsonNode s : bot.ofType("state")) {
            state = s.path("state");
        }
        if (state == null) {
            state = bot.await("state", m -> true, WAIT).path("state");
        }
        int you = state.path("youId").asInt();
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == you) {
                return p.path("hand");
            }
        }
        throw new AssertionError("own player missing: " + state);
    }
}
