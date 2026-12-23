package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.phase.PhaseType;
import forge.game.player.PlayerView;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Fewer clicks (phase 076): a "you may" question answered for the rest of the game, passing until a phase of a
 * certain player, and several attackers with one click.
 */
@ExtendWith(TestSeed.class)
class ScenarioFewerClicksTest {

    @Test
    void anAnswerIsRememberedForEveryCopyUntilItIsTakenBack() throws Exception {
        try (Scenario s = Scenario.start("may-always")) {
            s.click(s.card("Grizzly Bears"));
            JsonNode question = s.payAndResolve();
            assertTrue(question.path("canRemember").asBoolean(), question.toString());
            always(s, true);
            assertEmptyStackAndNoQuestion(s.passUntilStackEmpty()); // the second copy resolves without asking
            JsonNode after = s.state();
            assertEquals(22, life(after), after.toString());
            JsonNode remembered = after.path("autoYields").path(0);
            assertEquals("yes", remembered.path("answer").asText(), after.toString());
            assertTrue(remembered.path("text").asText().startsWith("Soul's Attendant: "), remembered.toString());

            s.click(s.card("Hill Giant"));
            assertEmptyStackAndNoQuestion(s.payAndResolve());
            assertEquals(24, s.me().path("life").asInt(), "both copies, without a question");

            s.act("{\"kind\":\"stopAutoYield\",\"id\":" + remembered.path("id").asInt() + "}");
            s.awaitState(st -> st.path("autoYields").isEmpty());
            s.click(s.card("Llanowar Elves"));
            assertTrue(s.payAndResolve().path("canRemember").asBoolean(), "asks again");
            s.assertNoCrash();
        }
    }

    @Test
    void alwaysNoDeclinesEveryCopy() throws Exception {
        try (Scenario s = Scenario.start("may-always")) {
            s.click(s.card("Grizzly Bears"));
            s.payAndResolve();
            always(s, false);
            assertEmptyStackAndNoQuestion(s.passUntilStackEmpty());
            JsonNode after = s.state();
            assertEquals("no", after.path("autoYields").path(0).path("answer").asText(), after.toString());
            assertEquals(20, life(after));
        }
    }

    /** The bot has no stop in anybody else's turn: Forge must still ask at the target, and only there. */
    @Test
    void forgePassesUntilThePhaseOfTheChosenPlayer() throws Exception {
        try (Scenario s = Scenario.startCommander("pass-until", 3)) {
            s.act("{\"kind\":\"setPhaseStops\",\"ownTurn\":[\"MAIN1\",\"MAIN2\"],\"opponentTurn\":[]}");
            s.settle();
            int second = s.state().path("players").get(2).path("id").asInt();
            s.act("{\"kind\":\"passUntil\",\"playerId\":" + second + ",\"phase\":\"END_OF_TURN\"}");
            JsonNode passing =
                    s.awaitState(st -> st.path("passUntil").path("playerId").asInt(-1) == second);
            assertEquals("END_OF_TURN", passing.path("passUntil").path("phase").asText());

            s.await("prompt", m -> m.path("priority").asBoolean());
            s.settle();
            assertEquals("END_OF_TURN", s.state().path("phase").asText());
            assertEquals(second, s.state().path("activePlayerId").asInt());
            assertTrue(s.state().path("passUntil").isNull(), s.state().toString());

            // From here on the player's own stops count again: the next one is their first main phase, and in the
            // round after it nobody asks in that end step any more.
            s.ok();
            s.await("prompt", m -> m.path("priority").asBoolean());
            s.settle();
            assertEquals("MAIN1", s.state().path("phase").asText());
            assertEquals(s.state().path("youId"), s.state().path("activePlayerId"));
            assertTrue(s.controller().isUiSetToSkipPhase(playerView(s, second), PhaseType.END_OF_TURN));
            s.assertNoCrash();
        }
    }

    @Test
    void passingCanBeStoppedEarly() throws Exception {
        try (Scenario s = Scenario.startCommander("pass-until", 3)) {
            s.act("{\"kind\":\"setPhaseStops\",\"ownTurn\":[\"MAIN1\",\"MAIN2\"],\"opponentTurn\":[]}");
            s.settle();
            int second = s.state().path("players").get(2).path("id").asInt();
            s.act("{\"kind\":\"passUntil\",\"playerId\":" + second + ",\"phase\":\"END_OF_TURN\"}");
            s.awaitState(st -> st.path("passUntil").isObject());
            s.act("{\"kind\":\"stopPassUntil\"}");
            s.awaitState(st -> st.path("passUntil").isNull());
            // Forge asks again, still in the player's own turn: for attackers, or in the second main phase.
            s.await(
                    "prompt",
                    m -> m.path("priority").asBoolean()
                            || m.path("text").asText().startsWith("Select creatures to attack"));
            s.settle();
            assertEquals(s.state().path("youId"), s.state().path("activePlayerId"));
        }
    }

    @Test
    void passingUntilAPhaseWithoutPriorityIsRefused() throws Exception {
        try (Scenario s = Scenario.startCommander("pass-until", 3)) {
            int you = s.state().path("youId").asInt();
            s.act("{\"kind\":\"passUntil\",\"playerId\":" + you + ",\"phase\":\"UNTAP\"}");
            s.await("error", m -> "invalid_phase".equals(m.path("code").asText()));
            s.act("{\"kind\":\"passUntil\",\"playerId\":" + you + ",\"phase\":\"NOPE\"}");
            s.await("error", m -> "invalid_phase".equals(m.path("code").asText()));
            assertFalse(s.state().path("passUntil").isObject());
        }
    }

    @Test
    void aPileAttacksTheChosenPlayerWithOneClick() throws Exception {
        try (Scenario s = Scenario.startCommander("pass-until", 3)) {
            int second = s.state().path("players").get(2).path("id").asInt();
            s.ok();
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            s.ok();
            s.awaitPrompt("select player/card you wish to attack");
            s.settle();
            s.clickPlayer(second);
            s.settle();
            List<Integer> goblins = new ArrayList<>();
            for (JsonNode c : s.me().path("battlefield")) {
                if ("Goblin Piker".equals(c.path("name").asText())) {
                    goblins.add(c.path("id").asInt());
                }
            }
            s.act("{\"kind\":\"selectCards\",\"cardIds\":" + goblins + "}");
            JsonNode declared =
                    s.awaitState(st -> st.path("combat").path("attackers").size() == 3);
            for (JsonNode a : declared.path("combat").path("attackers")) {
                assertTrue(goblins.contains(a.path("attackerId").asInt()), a.toString());
                assertEquals(second, a.path("defender").path("id").asInt(), a.toString());
            }
        }
    }

    private static PlayerView playerView(Scenario s, int id) throws InterruptedException {
        return s.game().getView().getPlayers().stream()
                .filter(p -> p.getId() == id)
                .findFirst()
                .orElseThrow();
    }

    private static void always(Scenario s, boolean yes) {
        s.act("{\"kind\":\"alwaysAnswer\",\"yes\":" + yes + "}");
    }

    private static void assertEmptyStackAndNoQuestion(JsonNode prompt) {
        assertTrue(prompt.path("priority").asBoolean(), "a question instead of priority: " + prompt);
    }

    private static int life(JsonNode state) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                return p.path("life").asInt();
            }
        }
        return -1;
    }
}
