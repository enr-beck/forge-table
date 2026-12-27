package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Commander with three players (phase 050, Scenario): each attacker goes to the opponent clicked before it, and
 * "Attack with all" (Forge's alphaStrike, the second button of InputAttack) sends every creature at the opponent
 * clicked first; a player who dies is out while the other two play on, watched by a spectator (phase 051) who sees
 * nothing hidden.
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

    /** Cards the spectator must never learn: every hand, every library, the bot's face-down card. */
    private static final List<String> SECRETS = List.of(
            "Giant Growth",
            "Doom Blade",
            "Counterspell",
            "Colossal Dreadmaw",
            "Craw Wurm",
            "Serra Angel",
            "Grizzly Bears");

    @Test
    void aPlayerKilledIsOutTheOthersPlayOnAndASpectatorSeesNothingHidden() throws Exception {
        try (Scenario s = Scenario.startCommander("eliminate-multiplayer", 3)) {
            FuzzSpectator watcher = s.watch();
            JsonNode players = s.state().path("players");
            int me = players.get(0).path("id").asInt();
            int victim = players.get(1).path("id").asInt();
            int other = players.get(2).path("id").asInt();
            // A latecomer gets the board at once: the Mountain by name, the exiled face-down card without one.
            JsonNode seen = watcher.client
                    .await("state", m -> m.path("state").path("players").size() == 3, Scenario.WAIT)
                    .path("state");
            assertTrue(
                    Scenario.names(seen.path("players").get(0), "battlefield").contains("Mountain"), seen.toString());
            JsonNode faceDown = seen.path("players").get(0).path("exile").path(0);
            assertTrue(faceDown.path("faceDown").asBoolean(), seen.toString());
            assertTrue(faceDown.path("otherFace").isNull(), faceDown.toString());
            assertEquals(2, seen.path("players").get(0).path("handSize").asInt(), seen.toString());

            s.click(s.card("Lightning Bolt"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), victim));
            s.clickPlayer(victim);
            s.payAndResolve();
            JsonNode after = s.awaitState(st -> out(st, victim));
            assertFalse(after.path("gameOver").asBoolean(), "two players are left: " + after);
            assertFalse(out(after, other), after.toString());
            watcher.client.await("state", m -> out(m.path("state"), victim), Scenario.WAIT);

            // The game goes on: the next turn is the third player's, the one who is out is skipped.
            JsonNode next = s.passUntil(st -> st.path("activePlayerId").isInt()
                    && st.path("activePlayerId").asInt() != me);
            assertEquals(other, next.path("activePlayerId").asInt(), next.toString());
            watcher.client.await(
                    "state", m -> m.path("state").path("activePlayerId").asInt() == other, Scenario.WAIT);
            assertTrue(s.bot.ofType("gameOver").isEmpty(), s.bot.tail());
            assertTrue(watcher.client.ofType("gameOver").isEmpty(), watcher.client.tail());

            // The bolt was cast in the open, so the spectator saw it; nothing hidden reached it in any message.
            assertTrue(watcher.client.received.toString().contains("Lightning Bolt"), watcher.client.tail());
            synchronized (watcher.client.received) {
                for (JsonNode m : watcher.client.received) {
                    for (String secret : SECRETS) {
                        assertFalse(m.toString().contains(secret), "the spectator learned " + secret + ": " + m);
                    }
                }
            }
            assertEquals(List.of(), watcher.problems(List.of(s.bot), null));
            s.assertNoCrash();
        }
    }

    /**
     * Found by the fuzz test (Commander, 4 seats): a player who conceded while Forge waited for them (here: their
     * priority in their own main phase) left Forge's game thread waiting for that input for ever, so the game froze
     * for everybody else. Forge releases such inputs only when the whole game is over.
     */
    @Test
    void concedingWhileForgeWaitsForYouLetsTheOthersPlayOn() throws Exception {
        try (Scenario s = Scenario.startCommander("attack-multiplayer", 3)) {
            int me = s.me().path("id").asInt();
            s.act("{\"kind\":\"concede\"}");
            JsonNode after = s.awaitState(st -> out(st, me));
            assertFalse(after.path("gameOver").asBoolean(), "two players are left: " + after);
            // The next player's turn begins: Forge's game thread no longer waits for the player who left.
            JsonNode next = s.awaitState(st -> st.path("activePlayerId").isInt()
                    && st.path("activePlayerId").asInt() != me);
            assertTrue(out(next, me), next.toString());
            assertTrue(s.bot.ofType("gameOver").isEmpty(), s.bot.tail());
            s.assertNoCrash();
        }
    }

    /**
     * Found by the fuzz test (Commander, 3 seats): when a player loses, Forge reveals their face-down cards to all
     * players who ever sat at the table and waits until each has closed the dialog, also for a player who is out and may
     * have left long ago. The game stood still until FT_REPLY_TIMEOUT_SECONDS.
     */
    @Test
    void aPlayerWhoIsOutIsNotAskedAnythingAnyMore() throws Exception {
        try (Scenario s = Scenario.startCommander("face-down-out-multiplayer", 3)) {
            int me = s.me().path("id").asInt();
            int asked = s.bot.ofType("request").size(); // Forge's notice about the AI's deck at the start
            s.act("{\"kind\":\"concede\"}");
            s.awaitState(st -> out(st, me));
            // The next player dies in their upkeep, so the game is over without the bot answering anything.
            s.await("gameOver", m -> true);
            assertEquals(asked, s.bot.ofType("request").size(), "asked although out of the game: " + s.bot.tail());
            s.assertNoCrash();
        }
    }

    private static boolean out(JsonNode state, int playerId) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == playerId) {
                return p.path("out").asBoolean();
            }
        }
        return false;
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
