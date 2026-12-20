package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 046, from a test game against the AI: Professor Dellian Fel's emblem and Amalia Benavides Aguirre both
 * trigger on each life gain. The emblem comes with its text and the emblem flag, the order of the two triggers is
 * marked as simultaneous abilities, and the explore question comes with the revealed card.
 */
@ExtendWith(TestSeed.class)
class ScenarioEmblemTest {

    @Test
    void emblemTriggerOrderAndExploreQuestion() throws Exception {
        try (Scenario s = Scenario.start("explore-emblem")) {
            s.click(s.card("Professor Dellian Fel"));
            JsonNode abilities = s.awaitRequest("choose");
            s.choose(abilities, Scenario.option(abilities, "emblem"));
            s.passUntilStackEmpty();

            JsonNode emblem = s.me().path("command").get(0);
            assertTrue(emblem.path("emblem").asBoolean(), emblem.toString());
            assertTrue(emblem.path("name").asText().startsWith("Emblem"), emblem.toString());
            assertTrue(emblem.path("text").asText().contains("Whenever you gain life"), emblem.toString());

            // Grizzly Bears enters: Soul Warden and Essence Warden. Each life gain triggers Amalia and the emblem.
            s.click(s.card("Grizzly Bears"));
            JsonNode next = s.payAndResolve();
            boolean sawOrder = false;
            boolean sawExplore = false;
            int opponent = s.opponent().path("id").asInt();
            for (int i = 0; i < 30 && !isEmptyStackPriority(next); i++) {
                String kind = next.path("request").path("kind").asText();
                if ("order".equals(kind)) {
                    sawOrder = true;
                    assertTrue(
                            next.path("request").path("simultaneousAbilities").asBoolean(), next.toString());
                    int n = next.path("request").path("items").size();
                    int[] order = new int[n];
                    for (int k = 0; k < n; k++) {
                        order[k] = k;
                    }
                    s.choose(next, order);
                } else if ("request".equals(next.path("type").asText())) {
                    s.choose(next); // the reveal: nothing to choose
                } else if (next.path("text").asText().contains("Put ")) {
                    // "[Explore] Put Opt in your graveyard?": the card is not in the state, it comes with the prompt
                    sawExplore = true;
                    JsonNode shown = next.path("shownCard");
                    assertEquals(next.path("cardId").asInt(), shown.path("id").asInt(), next.toString());
                    assertTrue(
                            next.path("text")
                                    .asText()
                                    .contains(shown.path("name").asText()),
                            next.toString());
                    assertEquals("library", shown.path("zone").asText());
                    s.ok();
                } else if (next.path("text").asText().contains("target")) {
                    s.clickPlayer(opponent);
                } else {
                    s.ok();
                }
                next = s.passUntilStackEmpty();
            }
            assertTrue(sawOrder, "Forge asked for the order of the simultaneous triggers");
            assertTrue(sawExplore, "Amalia explored onto a nonland card");
            assertTrue(s.opponent().path("life").asInt() < 20, "the emblem made the opponent lose life");
            s.assertNoCrash();
        }
    }

    @Test
    void aPromptWithoutACardOffTheTableHasNoShownCard() throws Exception {
        try (Scenario s = Scenario.start("explore-emblem")) {
            JsonNode prompt = s.await("prompt", m -> m.path("priority").asBoolean());
            assertTrue(prompt.path("shownCard").isNull(), prompt.toString());
        }
    }

    private static boolean isEmptyStackPriority(JsonNode m) {
        return "prompt".equals(m.path("type").asText())
                && m.path("priority").asBoolean()
                && m.path("text").asText().contains("Stack: Empty");
    }
}
