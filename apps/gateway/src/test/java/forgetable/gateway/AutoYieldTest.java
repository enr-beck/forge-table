package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Auto-yield for one card's ability (Soul Warden: "Whenever another creature enters, you gain 1 life"):
 * Forge stops for it at first, not any more once it is chosen, and again after it is taken back.
 */
@ExtendWith(TestSeed.class)
class AutoYieldTest {

    private static final Duration SHORT = Duration.ofSeconds(10);
    private static final String DECK = "26 Plains\n6 Soul Warden\n28 Savannah Lions\n";

    @Test
    void forgePassesForTheChosenAbilityUntilItIsTakenBack() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        TestClient bot = TestClient.connect(server.start("127.0.0.1", 0));
        try {
            bot.msg("type", "createRoom", "playerName", "Bot", "opponent", "ai", "aiDeck", null);
            bot.await("joined", m -> true, SHORT);
            bot.msg("type", "setDeck", "deck", DECK);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
            bot.autoPlay = true;
            bot.playCards = true;
            bot.attacks = false; // the game must last until the ability has triggered often enough
            bot.holdAtPrompt = text -> text.startsWith("Priority") && isAsked(top(bot), null);
            bot.msg("type", "setReady", "ready", true);
            waitForHold(bot);

            JsonNode asked = top(bot);
            int warden = asked.path("sourceCardId").asInt();
            int from = bot.received.size();
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"startAutoYield\",\"stackId\":"
                    + asked.path("id").asInt() + "}}");
            JsonNode chosen = waitForYields(bot, from, 1).path(0);
            assertEquals(asked.path("text").asText(), chosen.path("text").asText());
            bot.autoPlay = true;

            // The same card triggers again (another stack item): Forge passes without a prompt.
            bot.await(
                    "state",
                    m -> {
                        JsonNode item = m.path("state").path("stack").path(0);
                        return item.path("sourceCardId").asInt() == warden
                                && item.path("id").asInt() != asked.path("id").asInt()
                                && item.path("autoYield").asBoolean();
                    },
                    GameHarness.timeout());
            assertNoPromptForYielded(bot, from);

            bot.holdAtPrompt = text -> text.startsWith("Priority") && isAsked(top(bot), warden);
            from = bot.received.size();
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"stopAutoYield\",\"id\":"
                    + chosen.path("id").asInt() + "}}");
            waitForYields(bot, from, 0);
            waitForHold(bot); // Forge asks for this card again
            assertTrue(bot.ofType("error").isEmpty(), bot.ofType("error").toString());
        } finally {
            bot.close();
            server.stop();
            synchronized (bot.received) {
                Files.writeString(
                        Path.of("target", "auto-yield-transcript.jsonl"),
                        bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
            }
        }
    }

    /** An ability of this card (null = of any) for which Forge still asks. Spells have autoYield null. */
    private static boolean isAsked(JsonNode item, Integer card) {
        return item.path("autoYield").isBoolean()
                && !item.path("autoYield").asBoolean()
                && item.path("text").asText().contains("gain")
                && (card == null || item.path("sourceCardId").asInt() == card);
    }

    private static JsonNode top(TestClient bot) {
        List<JsonNode> states = bot.ofType("state");
        return states.get(states.size() - 1).path("state").path("stack").path(0);
    }

    /** The bot plays inside await, so this waits for a message that never comes, in short pieces. */
    private static void waitForHold(TestClient bot) throws Exception {
        long until = System.nanoTime() + GameHarness.timeout().toNanos();
        Thread player = new Thread(() -> {
            try {
                bot.await("never", m -> false, GameHarness.timeout());
            } catch (InterruptedException | AssertionError e) {
                // expected: the test goes on as soon as the bot holds
            }
        });
        player.setDaemon(true);
        player.start();
        while (bot.autoPlay && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        player.interrupt();
        player.join();
        assertFalse(bot.autoPlay, "Forge never asked for the ability");
    }

    private static JsonNode waitForYields(TestClient bot, int from, int count) throws Exception {
        long until = System.nanoTime() + SHORT.toNanos();
        while (System.nanoTime() < until) {
            for (JsonNode m : since(bot, from)) {
                JsonNode yields = m.path("state").path("autoYields");
                if (yields.isArray() && yields.size() == count) {
                    return yields;
                }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("no state with " + count + " auto-yields: " + bot.tail());
    }

    private static void assertNoPromptForYielded(TestClient bot, int from) {
        JsonNode item = null;
        for (JsonNode m : since(bot, from)) {
            if ("state".equals(m.path("type").asText())) {
                item = m.path("state").path("stack").path(0);
            } else if ("prompt".equals(m.path("type").asText())
                    && m.path("text").asText().startsWith("Priority")
                    && item != null) {
                assertFalse(item.path("autoYield").asBoolean(), "asked although it passes for " + item);
            }
        }
    }

    private static List<JsonNode> since(TestClient bot, int from) {
        synchronized (bot.received) {
            return new ArrayList<>(bot.received.subList(from, bot.received.size()));
        }
    }
}
