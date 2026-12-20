package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * hasPriority per player follows Forge's priority player, also for the first priority prompt of a game, before
 * anybody passed. Forge's own flag (PlayerView.getHasPriority) is set only after a round of priority, so a game that
 * starts with a priority prompt showed nobody with priority, and the client (phase 047) showed no buttons at all.
 */
@ExtendWith(TestSeed.class)
class ScenarioPriorityTest {

    @Test
    void theFirstPriorityPromptOfAGameShowsWhoHasPriority() throws Exception {
        try (Scenario s = Scenario.start("drop-targets")) {
            assertTrue(s.me().path("hasPriority").asBoolean(), s.state().toString());
            assertFalse(s.opponent().path("hasPriority").asBoolean(), s.state().toString());
            s.assertNoCrash();
        }
    }
}
