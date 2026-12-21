package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * buttons.autoPay tells the mana payment of an own spell (the client may press Auto by itself) from a cost
 * asked while something resolves, where paying is a decision. Mogg War Marshal has both: {1}{R} to cast it,
 * and echo {1}{R} in the next own upkeep. Starts from a fixed board (scenario auto-pay); the AI has only lands.
 */
@ExtendWith(TestSeed.class)
class AutoPayTest {

    @Test
    void onlyTheOwnSpellIsMarkedForAutoPay() throws Exception {
        try (Scenario s = Scenario.start("auto-pay")) {
            TestClient bot = s.bot;
            bot.playCards = true;
            bot.resume(); // also decides on the prompt that is already open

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
