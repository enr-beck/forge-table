package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * buttons.autoPay tells the mana payment of an own spell (the client may press Auto by itself) from a cost
 * asked while something resolves, where paying is a decision. Mogg War Marshal has both: {1}{R} to cast it,
 * and echo {1}{R} in the next own upkeep.
 */
@ExtendWith(TestSeed.class)
class AutoPayTest {

    private static final String DECK = "26 Mountain\n34 Mogg War Marshal\n";

    /** Only lands: the AI never attacks, so the bot cannot lose before it is asked for echo, whatever the shuffle. */
    private static final String HARMLESS_AI_DECK = "60 Forest\n";

    @Test
    void onlyTheOwnSpellIsMarkedForAutoPay() throws Exception {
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
                    HARMLESS_AI_DECK,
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

            JsonNode echo = bot.await(
                    "prompt",
                    m -> isPayment(m) && m.path("text").asText().toLowerCase().contains("echo"),
                    Duration.ofSeconds(60));
            JsonNode cast = bot.await(
                    "prompt",
                    m -> isPayment(m) && !m.path("text").asText().toLowerCase().contains("echo"),
                    Duration.ofSeconds(1));

            assertTrue(autoPayBefore(bot, cast), "casting: " + cast);
            assertEquals(false, autoPayBefore(bot, echo), "echo: " + echo);
            for (JsonNode b : bot.ofType("buttons")) {
                assertTrue(
                        !b.path("autoPay").asBoolean()
                                || "Auto".equals(b.path("okLabel").asText()),
                        "not a payment: " + b);
            }
        } finally {
            bot.close();
            server.stop();
        }
    }

    private static boolean isPayment(JsonNode prompt) {
        return prompt.path("text").asText().contains("Pay Mana Cost");
    }

    /** autoPay of the last buttons before this prompt (Forge sends the buttons first). */
    private static boolean autoPayBefore(TestClient bot, JsonNode prompt) {
        synchronized (bot.received) {
            List<JsonNode> all = bot.received;
            for (int i = all.indexOf(prompt); i >= 0; i--) {
                if ("buttons".equals(all.get(i).path("type").asText())) {
                    return all.get(i).path("autoPay").asBoolean();
                }
            }
        }
        throw new AssertionError("no buttons before " + prompt);
    }
}
