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
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Passing for things on the stack. "Pass until the stack is empty": Forge resolves several triggers without
 * asking, then asks again the next time. Auto-yield for one card's ability (Soul Warden: "Whenever another creature enters, you gain 1 life"):
 * Forge stops for it at first, not any more once it is chosen, and again after it is taken back.
 */
@ExtendWith(TestSeed.class)
class AutoYieldTest {

    private static final Duration SHORT = Duration.ofSeconds(10);
    private static final String DECK = "26 Plains\n6 Soul Warden\n28 Savannah Lions\n";

    /**
     * Only lands: the AI never attacks, so the bot (which never blocks well) cannot lose before Forge has asked
     * for Soul Warden twice, whatever the shuffle. With the default AI deck it died in turn 10 with some seeds.
     */
    private static final String HARMLESS_AI_DECK = "60 Forest\n";

    @Test
    void forgePassesForTheChosenAbilityUntilItIsTakenBack() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        TestClient bot = TestClient.connect(server.start("127.0.0.1", 0));
        try {
            bot.holdAtPrompt = text -> text.startsWith("Priority") && isAsked(top(bot), null);
            startGame(bot, DECK);
            waitForHold(bot);

            JsonNode asked = top(bot);
            int warden = asked.path("sourceCardId").asInt();
            int from = bot.received.size();
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"startAutoYield\",\"stackId\":"
                    + asked.path("id").asInt() + "}}");
            JsonNode chosen = waitForYields(bot, from, 1).path(0);
            assertEquals(asked.path("text").asText(), chosen.path("text").asText());
            bot.resume(); // Forge may already have passed for the trigger and asked again while the bot held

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
            writeTranscript(bot, "auto-yield");
        }
    }

    @Test
    void passUntilTheStackIsEmptyResolvesAllOfItOnce() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        TestClient bot = TestClient.connect(server.start("127.0.0.1", 0));
        try {
            // Several Soul Wardens trigger together.
            bot.holdAtPrompt = text -> text.startsWith("Priority") && stack(bot).size() >= 2;
            startGame(bot, "26 Plains\n34 Soul Warden\n");
            waitForHold(bot);

            int from = bot.received.size();
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"passUntilStackEmpty\"}}");
            // The bot does not answer anything here: the stack only empties if Forge passes by itself.
            long until = System.nanoTime() + SHORT.toNanos();
            while (stack(bot).size() > 0 && System.nanoTime() < until) {
                Thread.sleep(20);
            }
            assertEquals(0, stack(bot).size(), "the stack did not resolve: " + bot.tail());
            for (JsonNode m : since(bot, from)) {
                if ("state".equals(m.path("type").asText())
                        && m.path("state").path("stack").isEmpty()) {
                    break;
                }
                assertFalse(m.path("text").asText().startsWith("Priority"), "asked before the stack was empty: " + m);
            }

            // Only for this stack: the next time Forge asks again.
            waitForPriority(bot, from);
            bot.holdAtPrompt = text -> text.startsWith("Priority") && stack(bot).size() > 0;
            bot.autoPlay = true;
            // This prompt came while the bot was holding, so it will not answer it by itself.
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
            waitForHold(bot);
            assertTrue(bot.ofType("error").isEmpty(), bot.ofType("error").toString());
        } finally {
            bot.close();
            server.stop();
            writeTranscript(bot, "pass-until-stack-empty");
        }
    }

    /** Forge asks for priority (again) after message number "from". */
    private static void waitForPriority(TestClient bot, int from) throws Exception {
        long until = System.nanoTime() + SHORT.toNanos();
        while (System.nanoTime() < until) {
            for (JsonNode m : since(bot, from)) {
                if ("prompt".equals(m.path("type").asText())
                        && m.path("text").asText().startsWith("Priority")) {
                    Thread.sleep(300); // the buttons that belong to it
                    return;
                }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Forge did not ask again: " + bot.tail());
    }

    private static void writeTranscript(TestClient bot, String name) throws Exception {
        synchronized (bot.received) {
            Files.writeString(
                    Path.of("target", name + "-transcript.jsonl"),
                    bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
        }
    }

    /** Against an AI with only lands; the bot plays its cards but never attacks, so the game lasts long enough. */
    private static void startGame(TestClient bot, String deck) throws Exception {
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
        bot.await("joined", m -> true, SHORT);
        bot.msg("type", "setDeck", "deck", deck);
        bot.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
        bot.autoPlay = true;
        bot.playCards = true;
        bot.attacks = false;
        bot.msg("type", "setReady", "ready", true);
    }

    /** An ability of this card (null = of any) for which Forge still asks. Spells have autoYield null. */
    private static boolean isAsked(JsonNode item, Integer card) {
        return item.path("autoYield").isBoolean()
                && !item.path("autoYield").asBoolean()
                && item.path("text").asText().contains("gain")
                && (card == null || item.path("sourceCardId").asInt() == card);
    }

    private static JsonNode top(TestClient bot) {
        return stack(bot).path(0);
    }

    private static JsonNode stack(TestClient bot) {
        List<JsonNode> states = bot.ofType("state");
        return states.get(states.size() - 1).path("state").path("stack");
    }

    /** The bot plays inside await, so this waits for a message that never comes, in short pieces. */
    private static void waitForHold(TestClient bot) throws Exception {
        long until = System.nanoTime() + GameHarness.timeout().toNanos();
        // What ended the bot's thread early (a stall, the game being over), so the test fails at once with it
        // instead of waiting out the whole time limit with nobody playing.
        AtomicReference<AssertionError> failure = new AtomicReference<>();
        Thread player = new Thread(() -> {
            try {
                bot.await("never", m -> false, GameHarness.timeout());
            } catch (InterruptedException e) {
                // expected: the test goes on as soon as the bot holds
            } catch (AssertionError e) {
                failure.set(e);
            }
        });
        player.setDaemon(true);
        player.start();
        while (bot.autoPlay && player.isAlive() && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        player.interrupt();
        player.join();
        if (bot.autoPlay && failure.get() != null) {
            throw failure.get();
        }
        assertFalse(bot.autoPlay, "Forge never asked for the ability: " + bot.tail());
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
