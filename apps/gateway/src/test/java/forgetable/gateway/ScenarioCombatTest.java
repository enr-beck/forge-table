package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/** Attacking something other than the player (Scenario): a planeswalker and a battle, chosen as defender. */
@ExtendWith(TestSeed.class)
class ScenarioCombatTest {

    @Test
    void attackAPlaneswalkerAndABattle() throws Exception {
        try (Scenario s = Scenario.start("attack-planeswalker")) {
            s.ok(); // main phase -> beginning of combat
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            s.ok();
            s.awaitPrompt("select player/card you wish to attack");
            s.settle();
            int jace = s.card("Jace Beleren");
            int battle = s.card("Invasion of Ravnica");
            int bears = s.card("Grizzly Bears");
            int giant = s.card("Hill Giant");

            // Forge's InputAttack: a click on a defender makes it the one the next attackers attack.
            s.click(jace);
            s.settle();
            s.click(bears);
            s.awaitState(st -> defenderOf(st, bears) != null);
            s.click(battle);
            s.settle();
            s.click(giant);
            JsonNode declared = s.awaitState(st -> defenderOf(st, giant) != null);
            assertEquals("card:" + jace, defenderOf(declared, bears));
            assertEquals("card:" + battle, defenderOf(declared, giant));

            s.ok(); // declare; the AI has nothing to block with
            JsonNode after = s.passUntil(st -> loyalty(st, jace) == 1 && counter(st, battle, "Defense") == 1);
            assertEquals(20, after.path("players").get(1).path("life").asInt(), "nobody attacked the player");
        }
    }

    /** Passing the turn while Forge asks for attackers ends the declaration without an attack. */
    @Test
    void passUntilEndOfTurnEndsTheAttackDeclaration() throws Exception {
        try (Scenario s = Scenario.start("attack-planeswalker")) {
            int turn = s.state().path("turn").asInt();
            s.ok(); // main phase -> beginning of combat
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            s.ok();
            s.await("buttons", m -> m.path("attack").asBoolean());
            s.settle();
            s.act("{\"kind\":\"passUntilEndOfTurn\"}");
            JsonNode after = s.awaitState(st -> st.path("turn").asInt() > turn);
            assertEquals(20, after.path("players").get(1).path("life").asInt(), "nobody attacked");
        }
    }

    /** Passing the turn while Forge asks for blockers ends the declaration without a block. */
    @Test
    void passUntilEndOfTurnEndsTheBlockDeclaration() throws Exception {
        try (Scenario s = Scenario.start("block")) {
            // through the rest of the own turn and into the AI's attack
            JsonNode next = null;
            for (int i = 0; i < 40; i++) {
                next = s.await(m -> ("buttons".equals(m.path("type").asText())
                                && m.path("block").asBoolean())
                        || ("prompt".equals(m.path("type").asText())
                                && m.path("priority").asBoolean()));
                if (next.path("block").asBoolean()) {
                    break;
                }
                s.await("buttons", m -> m.path("okEnabled").asBoolean());
                s.ok();
            }
            assertTrue(next != null && next.path("block").asBoolean(), "the AI did not attack");
            s.settle();
            int aiTurn = s.state().path("turn").asInt();
            s.act("{\"kind\":\"passUntilEndOfTurn\"}");
            JsonNode after = s.awaitState(st -> st.path("turn").asInt() > aiTurn);
            assertEquals(17, after.path("players").get(0).path("life").asInt(), "the Hill Giant was not blocked");
        }
    }

    /** "card:ID" or "player:ID" of what this attacker attacks, null if it does not attack. */
    private static String defenderOf(JsonNode state, int attacker) {
        for (JsonNode a : state.path("combat").path("attackers")) {
            if (a.path("attackerId").asInt() == attacker) {
                JsonNode d = a.path("defender");
                return d.path("kind").asText() + ":" + d.path("id").asInt();
            }
        }
        return null;
    }

    private static int loyalty(JsonNode state, int cardId) {
        return counter(state, cardId, "Loyalty");
    }

    private static int counter(JsonNode state, int cardId, String counter) {
        for (JsonNode p : state.path("players")) {
            for (JsonNode c : p.path("battlefield")) {
                if (c.path("id").asInt() == cardId) {
                    return c.path("counters").path(counter).asInt();
                }
            }
        }
        return -1;
    }
}
