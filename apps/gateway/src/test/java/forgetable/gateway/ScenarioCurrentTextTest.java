package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 056: Forge's current card text next to the printed one. Gained abilities show up in it, lost ones are gone,
 * and for a card nothing happened to the two are the same, so the client can offer the printed text only on a change.
 */
@ExtendWith(TestSeed.class)
class ScenarioCurrentTextTest {

    @Test
    void currentTextShowsGainedAndLostAbilities() throws Exception {
        try (Scenario s = Scenario.start("current-text")) {
            // Unchanged: Forge's current text is the printed text, character for character.
            JsonNode levitation = card(s.me(), "Levitation");
            assertEquals(levitation.path("text"), levitation.path("currentText"), levitation.toString());
            JsonNode angel = card(s.me(), "Serra Angel");
            assertEquals(angel.path("text"), angel.path("currentText"), angel.toString());

            // Gained: Levitation gives the vanilla Grizzly Bears flying.
            JsonNode bears = card(s.me(), "Grizzly Bears");
            assertEquals("", bears.path("text").asText(), bears.toString());
            assertEquals("Flying", bears.path("currentText").asText(), bears.toString());

            // Lost: Turn to Frog takes all of Serra Angel's abilities; the printed text stays.
            int angelId = angel.path("id").asInt();
            s.click(s.card("Turn to Frog"));
            s.await("selection", m -> Scenario.offers(m, angelId));
            s.click(angelId);
            s.payAndResolve();
            s.awaitState(st -> card(s.me(), angelId).path("power").asInt() == 1);
            JsonNode frog = card(s.me(), angelId);
            assertEquals("Flying, vigilance", frog.path("text").asText(), frog.toString());
            assertTrue(frog.path("currentText").isNull(), frog.toString());
            s.assertNoCrash();
        }
    }

    private static JsonNode card(JsonNode player, String name) {
        for (JsonNode c : player.path("battlefield")) {
            if (name.equals(c.path("name").asText())) {
                return c;
            }
        }
        throw new AssertionError(name + " not on the battlefield: " + player.path("battlefield"));
    }

    private static JsonNode card(JsonNode player, int id) {
        for (JsonNode c : player.path("battlefield")) {
            if (c.path("id").asInt() == id) {
                return c;
            }
        }
        throw new AssertionError(id + " not on the battlefield: " + player.path("battlefield"));
    }
}
