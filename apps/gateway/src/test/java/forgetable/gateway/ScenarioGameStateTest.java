package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 054: the other face of double-faced cards, the real face of your own face-down cards (and nothing of the
 * opponent's), player counters, day/night and the storm count, all as Forge reports them.
 */
@ExtendWith(TestSeed.class)
class ScenarioGameStateTest {

    @Test
    void otherFacesCountersDayAndStorm() throws Exception {
        try (Scenario s = Scenario.start("game-state")) {
            JsonNode me = s.me();
            JsonNode opponent = s.opponent();

            // Transformed: the other face is the front.
            JsonNode aberration = card(me, "battlefield", "Insectile Aberration");
            assertEquals(
                    "Delver of Secrets",
                    aberration.path("otherFace").path("name").asText(),
                    aberration.toString());
            assertEquals(1, aberration.path("otherFace").path("power").asInt(), aberration.toString());
            // Front up, also the opponent's: the other face is the back.
            JsonNode delver = card(opponent, "battlefield", "Delver of Secrets");
            assertEquals(
                    "Insectile Aberration",
                    delver.path("otherFace").path("name").asText(),
                    delver.toString());
            // Modal double-faced card in the hand.
            JsonNode smashing = card(me, "hand", "Shatterskull Smashing");
            assertEquals(
                    "Shatterskull, the Hammer Pass",
                    smashing.path("otherFace").path("name").asText(),
                    smashing.toString());

            // Own face-down card: its real face for you.
            JsonNode ownFaceDown = faceDown(me);
            assertEquals(
                    "Grizzly Bears", ownFaceDown.path("otherFace").path("name").asText(), ownFaceDown.toString());
            // The opponent's face-down card: see HiddenInfoTest.

            assertEquals(
                    3,
                    me.path("counters").path("Energy").asInt(),
                    me.path("counters").toString());
            assertTrue(me.path("counters").path("Poison").isMissingNode(), "poison has its own field");
            assertTrue(s.state().path("dayTime").isNull(), s.state().toString());
            assertEquals(0, s.state().path("stormCount").asInt());
            assertFalse(s.state().path("extraTurn").asBoolean());

            // Casting a daybound creature: one spell this turn, and it becomes day.
            s.click(s.card("Tavern Ruffian"));
            s.payAndResolve();
            JsonNode state = s.awaitState(st -> "day".equals(st.path("dayTime").asText()));
            assertEquals(1, state.path("stormCount").asInt(), state.toString());
            JsonNode ruffian = card(s.me(), "battlefield", "Tavern Ruffian");
            assertEquals(
                    "Tavern Smasher", ruffian.path("otherFace").path("name").asText(), ruffian.toString());
            assertEquals(6, ruffian.path("otherFace").path("power").asInt(), ruffian.toString());
            s.assertNoCrash();
        }
    }

    private static JsonNode card(JsonNode player, String zone, String name) {
        for (JsonNode c : player.path(zone)) {
            if (name.equals(c.path("name").asText())) {
                return c;
            }
        }
        throw new AssertionError(name + " not in " + zone + ": " + player.path(zone));
    }

    private static JsonNode faceDown(JsonNode player) {
        JsonNode found = null;
        for (JsonNode c : player.path("battlefield")) {
            if (c.path("faceDown").asBoolean()) {
                found = c;
            }
        }
        assertNotNull(found, player.path("battlefield").toString());
        return found;
    }
}
