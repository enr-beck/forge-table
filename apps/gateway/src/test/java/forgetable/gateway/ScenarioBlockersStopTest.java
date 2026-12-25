package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * The stop after blockers are declared (PlayerActions.setPhaseStops): with the client's default stops (own main phases
 * only), Forge still stops there, and buttons.autoPass says whether the player can do anything.
 */
@ExtendWith(TestSeed.class)
class ScenarioBlockersStopTest {

    private static final String DEFAULT_STOPS =
            "{\"kind\":\"setPhaseStops\",\"ownTurn\":[\"MAIN1\",\"MAIN2\"],\"opponentTurn\":[]}";

    @Test
    void stopsAfterBlocksForACombatTrick() throws Exception {
        try (Scenario s = Scenario.start("block-trick")) {
            int bears = s.card("Grizzly Bears");
            int growth = s.card("Giant Growth");
            passUntilBlockDeclaration(s, DEFAULT_STOPS);
            s.click(bears);
            s.awaitState(st -> blocks(st, bears));
            s.ok();

            JsonNode buttons = awaitBlockersStepPriority(s);
            assertFalse(buttons.path("autoPass").asBoolean(), "Giant Growth can be cast: " + buttons);
            s.click(growth);
            s.await("selection", m -> Scenario.offers(m, bears));
            s.click(bears);
            s.payAndResolve();
            JsonNode after = s.passUntil(st ->
                    !Scenario.names(st.path("players").get(1), "battlefield").contains("Hill Giant"));
            assertTrue(
                    Scenario.names(after.path("players").get(0), "battlefield").contains("Grizzly Bears"),
                    "the Bears survived as 5/5");
        }
    }

    @Test
    void passesOnAfterBlocksWithNothingToDo() throws Exception {
        try (Scenario s = Scenario.start("block")) {
            passUntilBlockDeclaration(s, DEFAULT_STOPS);
            s.ok(); // no block
            JsonNode buttons = awaitBlockersStepPriority(s);
            assertTrue(buttons.path("autoPass").asBoolean(), "nothing to cast or activate: " + buttons);
        }
    }

    /** With a stop of the player's own after blockers, the client is not told to pass on. */
    @Test
    void ownStopAfterBlocksIsKept() throws Exception {
        try (Scenario s = Scenario.start("block")) {
            passUntilBlockDeclaration(
                    s,
                    "{\"kind\":\"setPhaseStops\",\"ownTurn\":[\"MAIN1\",\"MAIN2\"],"
                            + "\"opponentTurn\":[\"COMBAT_DECLARE_BLOCKERS\"]}");
            s.ok();
            JsonNode buttons = awaitBlockersStepPriority(s);
            assertFalse(buttons.path("autoPass").asBoolean(), "the player's own stop: " + buttons);
        }
    }

    /**
     * Sends the stops, ends the bot's main phase 2 (the scenario starts there) and passes at every prompt until
     * Forge asks the bot for blockers (the AI's Hill Giant attacks).
     */
    private static void passUntilBlockDeclaration(Scenario s, String stops) throws InterruptedException {
        s.act(stops);
        s.settle();
        s.ok();
        for (int i = 0; i < 40; i++) {
            JsonNode next = s.await(m -> ("buttons".equals(m.path("type").asText())
                            && m.path("block").asBoolean())
                    || ("prompt".equals(m.path("type").asText())
                            && m.path("priority").asBoolean()));
            if (next.path("block").asBoolean()) {
                s.settle();
                return;
            }
            s.await("buttons", m -> m.path("okEnabled").asBoolean());
            s.ok();
        }
        throw new AssertionError("the AI did not attack");
    }

    /** Waits for Forge's priority prompt after blockers are declared and returns the buttons that come with it. */
    private static JsonNode awaitBlockersStepPriority(Scenario s) throws InterruptedException {
        s.await(m -> "prompt".equals(m.path("type").asText())
                && m.path("priority").asBoolean()
                && m.path("text").asText().contains("Declare Blockers"));
        JsonNode buttons = s.await("buttons", m -> m.path("okEnabled").asBoolean());
        s.settle();
        return buttons;
    }

    private static boolean blocks(JsonNode state, int cardId) {
        for (JsonNode attacker : state.path("combat").path("attackers")) {
            for (JsonNode id : attacker.path("blockerIds")) {
                if (id.asInt() == cardId) {
                    return true;
                }
            }
        }
        return false;
    }
}
