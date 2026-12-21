package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 056: dice rolls and cards flipped onto the battlefield, passed on from Forge's game events like coin flips.
 * The results are up to Forge's random numbers, so the tests check only what holds for every result.
 */
@ExtendWith(TestSeed.class)
class ScenarioChanceTest {

    @Test
    void aDieRolledForASpell() throws Exception {
        try (Scenario s = Scenario.start("dice-and-orb")) {
            int bears = s.card("Grizzly Bears");
            s.click(s.card("Growth Spurt"));
            s.await("selection", m -> Scenario.offers(m, bears));
            s.click(bears);
            s.payAndResolve();
            List<JsonNode> rolls = s.receivedOfType("diceRoll");
            assertEquals(1, rolls.size(), rolls.toString());
            JsonNode die = rolls.get(0).path("dice").get(0);
            assertEquals(1, rolls.get(0).path("dice").size(), rolls.toString());
            assertEquals(6, die.path("sides").asInt(), die.toString());
            int result = die.path("result").asInt();
            assertTrue(result >= 1 && result <= 6, die.toString());
            // The die Forge rolled is the one that counted: Growth Spurt gives +X/+X.
            JsonNode bigger = s.awaitState(st -> power(st, bears) == 2 + result);
            assertEquals(2 + result, power(bigger, bears));
            s.assertNoCrash();
        }
    }

    @Test
    void chaosOrbFlipsOntoTheBattlefield() throws Exception {
        try (Scenario s = Scenario.start("dice-and-orb")) {
            int orb = s.card("Chaos Orb");
            int giant = s.card("Hill Giant");
            s.click(orb);
            // Forge asks where to flip it (chooseCardsForEffect) while the ability resolves: at the AI's Hill Giant.
            JsonNode where = s.payAndResolve();
            if (!"request".equals(where.path("type").asText())) {
                where = s.await(m -> "request".equals(m.path("type").asText())
                        || ("selection".equals(m.path("type").asText()) && Scenario.offers(m, giant)));
            }
            if ("request".equals(where.path("type").asText())) {
                s.choose(where, optionFor(where, giant));
            } else {
                s.click(giant);
            }
            s.passUntilStackEmpty();
            List<JsonNode> flips = s.receivedOfType("flipOntoBattlefield");
            assertEquals(1, flips.size(), "only the finished flip: " + flips);
            JsonNode flip = flips.get(0);
            assertEquals(orb, flip.path("cardId").asInt(), flip.toString());
            assertEquals("Chaos Orb", flip.path("cardName").asText(), flip.toString());
            int times = flip.path("timesFlipped").asInt();
            assertTrue(times >= 0 && times <= 2, flip.toString());
            List<String> hit = new java.util.ArrayList<>();
            flip.path("hitNames").forEach(n -> hit.add(n.asText()));
            if (times == 0) {
                assertTrue(hit.isEmpty(), "no flip, no hit: " + flip);
            }
            for (String name : hit) {
                assertTrue(
                        List.of("Hill Giant", "Llanowar Elves", "Forest").contains(name),
                        "lands only next to where it was aimed: " + flip);
            }
            // Then Forge destroys what it touched (the AI's cards are all different) and the orb itself.
            s.awaitState(st -> !Scenario.names(s.me(), "battlefield").contains("Chaos Orb"));
            List<String> left = Scenario.names(s.opponent(), "battlefield");
            for (String name : hit) {
                assertFalse(left.contains(name), name + " was hit but stays: " + left);
            }
            s.assertNoCrash();
        }
    }

    private static int optionFor(JsonNode request, int cardId) {
        JsonNode options = request.path("request").path("options");
        for (int i = 0; i < options.size(); i++) {
            if (options.get(i).path("ref").path("id").asInt() == cardId) {
                return i;
            }
        }
        throw new AssertionError(cardId + " not offered: " + request);
    }

    private static int power(JsonNode state, int cardId) {
        for (JsonNode p : state.path("players")) {
            for (JsonNode c : p.path("battlefield")) {
                if (c.path("id").asInt() == cardId) {
                    return c.path("power").asInt();
                }
            }
        }
        throw new AssertionError(cardId + " not on the battlefield: " + state);
    }
}
