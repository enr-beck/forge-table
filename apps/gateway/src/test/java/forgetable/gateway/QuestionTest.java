package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * buttons.question marks Forge's questions with two answers and nothing else; buttons.mulligan only the question
 * whether to keep the opening hand. Sacred Foundry asks
 * "Do you want to pay 2 life?" when it is played; before that Forge asks whether to keep the hand.
 */
@ExtendWith(TestSeed.class)
class QuestionTest {

    private static final String DECK = "60 Sacred Foundry\n";

    @Test
    void marksYesNoQuestionsOnly() throws Exception {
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
            bot.autoPlay = true;
            bot.playCards = true;
            bot.msg("type", "setReady", "ready", true);

            bot.await("prompt", m -> m.path("text").asText().contains("pay 2 life"), Duration.ofSeconds(60));
            bot.await("buttons", m -> "OK".equals(m.path("okLabel").asText()), Duration.ofSeconds(10));
            boolean payLife = false;
            boolean keep = false;
            for (JsonNode b : bot.ofType("buttons")) {
                String ok = b.path("okLabel").asText();
                if ("Yes".equals(ok) || "Keep".equals(ok)) {
                    assertTrue(b.path("question").asBoolean(), "not marked: " + b);
                    assertEquals(
                            "Keep".equals(ok) ? "keep" : null,
                            b.path("mulligan").textValue(),
                            "mulligan mark wrong: " + b);
                    payLife |= "Yes".equals(ok);
                    keep |= "Keep".equals(ok);
                } else if ("OK".equals(ok)) {
                    assertEquals(false, b.path("question").asBoolean(), "wrongly marked: " + b);
                    assertEquals(null, b.path("mulligan").textValue(), "wrongly marked as mulligan: " + b);
                }
            }
            assertTrue(payLife, "no yes/no question");
            assertTrue(keep, "no mulligan question");
        } finally {
            bot.close();
            server.stop();
        }
    }
}
