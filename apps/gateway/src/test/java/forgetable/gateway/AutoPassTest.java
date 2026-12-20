package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * buttons.autoPass: true exactly when Forge asks for priority with something on the stack and marks no card as
 * playable. The deck gives both cases whatever the lands: the first Mishra's Bauble (costs 0) on the stack (cannot
 * respond), and the next one while a Bauble is in play, which can be activated at any time (can respond).
 * buttons.autoEndMain: the same with an empty stack, only in the player's own main phases.
 */
@ExtendWith(TestSeed.class)
class AutoPassTest {

    private static final String DECK = "24 Mountain\n36 Mishra's Bauble\n";

    @Test
    void marksOnlyStackPromptsWithoutAnythingToDo() throws Exception {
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
            bot.await(
                    "state",
                    m -> m.path("state").path("turn").asInt() >= 8
                            || m.path("state").path("gameOver").asBoolean(),
                    GameHarness.timeout());
        } finally {
            bot.close();
            server.stop();
            synchronized (bot.received) {
                Files.writeString(
                        Path.of("target", "auto-pass-transcript.jsonl"),
                        bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
            }
        }

        int marked = 0;
        int canRespond = 0;
        int emptyStack = 0;
        int endMain = 0;
        // Forge sends a priority prompt as selection, prompt, buttons.
        JsonNode selection = null;
        String prompt = "";
        JsonNode state = null;
        for (JsonNode m : List.copyOf(bot.received)) {
            switch (m.path("type").asText()) {
                case "state" -> state = m.path("state");
                case "selection" -> selection = m;
                case "prompt" -> {
                    prompt = m.path("text").asText();
                    if (m.path("priority").asBoolean()) {
                        assertEquals(List.of("Bot"), PhaseStopsTest.withPriority(state), "marked when Forge asks");
                    }
                }
                case "buttons" -> {
                    boolean priority = prompt.startsWith("Priority: Bot")
                            && "OK".equals(m.path("okLabel").asText());
                    boolean stack = !prompt.contains("Stack: Empty");
                    boolean playable =
                            selection != null && selection.path("actionableIds").size() > 0;
                    assertEquals(
                            priority && stack && !playable,
                            m.path("autoPass").asBoolean(),
                            prompt + "\n" + selection + "\n" + m);
                    // Forge's prompt: "Priority: Bot / Turn: 3 (Bot) / Phase: Main phase, precombat / Stack: Empty"
                    boolean ownMain = prompt.contains("(Bot)") && prompt.contains("Phase: Main phase");
                    assertEquals(
                            priority && !stack && !playable && ownMain,
                            m.path("autoEndMain").asBoolean(),
                            prompt + "\n" + selection + "\n" + m);
                    if (m.path("autoEndMain").asBoolean()) {
                        endMain++;
                    }
                    if (m.path("autoPass").asBoolean()) {
                        marked++;
                    } else if (priority && stack) {
                        canRespond++;
                    } else if (priority && !playable) {
                        emptyStack++;
                    }
                }
                default -> {}
            }
        }
        System.err.println("autoPass: marked " + marked + ", can respond " + canRespond + ", empty stack " + emptyStack
                + ", end main " + endMain);
        assertTrue(marked > 0, "no prompt was marked");
        assertTrue(endMain > 0, "no main phase without anything to play");
        assertTrue(canRespond > 0, "no stack prompt with a possible response");
        assertTrue(emptyStack > 0, "no empty-stack prompt without a playable card");
    }
}
