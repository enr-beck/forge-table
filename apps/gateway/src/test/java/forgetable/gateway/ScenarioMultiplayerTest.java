package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Commander with three players (phase 050, Scenario): each attacker goes to the opponent clicked before it, and
 * "Attack with all" (Forge's alphaStrike, the second button of InputAttack) sends every creature at the opponent
 * clicked first.
 */
@ExtendWith(TestSeed.class)
class ScenarioMultiplayerTest {

    @Test
    void eachCreatureAttacksTheOpponentClickedBeforeIt() throws Exception {
        try (Scenario s = Scenario.startCommander("attack-multiplayer", 3)) {
            JsonNode players = s.state().path("players");
            assertEquals(3, players.size(), players.toString());
            int first = players.get(1).path("id").asInt();
            int second = players.get(2).path("id").asInt();
            s.ok(); // main phase -> beginning of combat
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            s.ok();
            s.awaitPrompt("select player/card you wish to attack");
            s.settle();
            int bears = s.card("Grizzly Bears");
            int giant = s.card("Hill Giant");

            // Forge's InputAttack: a click on a player makes them the one the next attackers attack.
            s.clickPlayer(second);
            s.settle();
            s.click(bears);
            s.awaitState(st -> defenderOf(st, bears) != null);
            s.clickPlayer(first);
            s.settle();
            s.click(giant);
            JsonNode declared = s.awaitState(st -> defenderOf(st, giant) != null);
            assertEquals("player:" + second, defenderOf(declared, bears));
            assertEquals("player:" + first, defenderOf(declared, giant));

            s.ok(); // declare; nobody can block
            JsonNode after = s.passUntil(st -> life(st, first) < 40 && life(st, second) < 40);
            assertEquals(37, life(after, first), "Hill Giant hit the first opponent");
            assertEquals(38, life(after, second), "Grizzly Bears hit the second opponent");
        }
    }

    @Test
    void attackWithAllGoesToTheOpponentClickedFirst() throws Exception {
        try (Scenario s = Scenario.startCommander("attack-multiplayer", 3)) {
            JsonNode players = s.state().path("players");
            assertEquals(3, players.size(), players.toString());
            int first = players.get(1).path("id").asInt();
            int second = players.get(2).path("id").asInt();
            s.ok(); // main phase -> beginning of combat
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            s.ok();
            s.awaitPrompt("select player/card you wish to attack");
            s.settle();
            int bears = s.card("Grizzly Bears");
            int giant = s.card("Hill Giant");

            // Forge's alphaStrike prefers the current defender over the first opponent.
            s.clickPlayer(second);
            s.settle();
            s.cancel(); // "Attack with all" while nobody attacks yet
            JsonNode declared = s.awaitState(st -> defenderOf(st, bears) != null && defenderOf(st, giant) != null);
            assertEquals("player:" + second, defenderOf(declared, bears));
            assertEquals("player:" + second, defenderOf(declared, giant));

            s.ok(); // declare; nobody can block
            JsonNode after = s.passUntil(st -> life(st, second) < 40);
            assertEquals(35, life(after, second), "both creatures hit the second opponent");
            assertEquals(40, life(after, first), "the first opponent was not attacked");
        }
    }

    private static String defenderOf(JsonNode state, int attacker) {
        for (JsonNode a : state.path("combat").path("attackers")) {
            if (a.path("attackerId").asInt() == attacker) {
                JsonNode d = a.path("defender");
                return d.path("kind").asText() + ":" + d.path("id").asInt();
            }
        }
        return null;
    }

    private static int life(JsonNode state, int playerId) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == playerId) {
                return p.path("life").asInt();
            }
        }
        throw new AssertionError("no player " + playerId);
    }
}
