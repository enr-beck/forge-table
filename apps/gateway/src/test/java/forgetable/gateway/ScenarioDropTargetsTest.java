package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 047: with Forge's priority prompt the selection names the possible targets of each actionable hand card, so
 * that a dragged card lights up only on those. They come from Forge (hexproof is Forge's business, not ours).
 */
@ExtendWith(TestSeed.class)
class ScenarioDropTargetsTest {

    @Test
    void handCardsComeWithForgesPossibleTargets() throws Exception {
        try (Scenario s = Scenario.start("drop-targets")) {
            int shock = s.card("Shock");
            int goblin = s.card("Raging Goblin");
            int land = s.card("Mountain");
            int bears = s.card("Grizzly Bears");
            int scout = s.card("Gladecover Scout");
            int me = s.me().path("id").asInt();
            int opponent = s.opponent().path("id").asInt();

            JsonNode selection = s.await("selection", m -> entry(m, shock) != null);
            JsonNode shockTargets = entry(selection, shock).path("targets");
            assertTrue(Scenario.containsPlayer(shockTargets, opponent), selection.toString());
            assertTrue(Scenario.containsPlayer(shockTargets, me), selection.toString());
            assertTrue(containsCard(shockTargets, bears), selection.toString());
            assertFalse(containsCard(shockTargets, scout), "hexproof: " + selection);

            JsonNode goblinEntry = entry(selection, goblin);
            assertEquals(0, goblinEntry.path("targets").size(), "a creature spell targets nothing: " + selection);
            JsonNode landEntry = entry(selection, land);
            assertTrue(landEntry == null || landEntry.path("targets").isEmpty(), selection.toString());
            s.assertNoCrash();
        }
    }

    private static JsonNode entry(JsonNode selection, int cardId) {
        for (JsonNode d : selection.path("dropTargets")) {
            if (d.path("cardId").asInt() == cardId) {
                return d;
            }
        }
        return null;
    }

    private static boolean containsCard(JsonNode refs, int cardId) {
        for (JsonNode r : refs) {
            if ("card".equals(r.path("kind").asText()) && r.path("id").asInt() == cardId) {
                return true;
            }
        }
        return false;
    }
}
