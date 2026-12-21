package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * buttons.autoPass: true exactly when Forge asks for priority with something on the stack and marks no card as
 * playable. buttons.autoEndMain: the same with an empty stack, only in the player's own main phases. A fixed board
 * (scenario auto-pass) gives every case: Ornithopter (costs 0) on the stack while Shock could answer it (can
 * respond), Shock on top with the only Mountain tapped (nothing to do), then the own main phase with an empty hand.
 */
@ExtendWith(TestSeed.class)
class AutoPassTest {

    @Test
    void marksOnlyStackPromptsWithoutAnythingToDo() throws Exception {
        TestClient bot;
        try (Scenario s = Scenario.start("auto-pass")) {
            bot = s.bot;
            int opponent = s.opponent().path("id").asInt();
            s.click(s.card("Ornithopter"));
            s.awaitPrompt("Stack: 1");
            s.settle();
            s.click(s.card("Shock"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.await("buttons", m -> m.path("okEnabled").asBoolean());
            s.ok(); // pay with Auto
            s.awaitPrompt("Stack: 2");
            s.settle();
            s.passUntilStackEmpty();
            assertEquals(18, s.opponent().path("life").asInt(), "Shock resolved");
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
