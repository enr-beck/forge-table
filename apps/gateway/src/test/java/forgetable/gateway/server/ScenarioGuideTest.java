package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import forgetable.gateway.protocol.ScenarioInfo;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The guide in the comment lines of a scenario file (phase 059): labels, steps, continuation lines, old files. */
class ScenarioGuideTest {

    @Test
    void readsGoalStepsAndExpectation() {
        ScenarioInfo info = ScenarioGuide.parse(
                "try-combat",
                List.of(
                        "# Goal: Trample damage with",
                        "#       several blockers.",
                        "",
                        "# Try: 1. Attack with Colossal Dreadmaw.",
                        "#      2. Split the damage",
                        "#         among the blockers.",
                        "#      3) Block in the AI's turn.",
                        "# Expect: The rest goes to the AI.",
                        "activeplayer=human",
                        "# A comment after the first game line is not part of the guide."));
        assertEquals("try-combat", info.name());
        assertEquals("Trample damage with several blockers.", info.goal());
        assertEquals(
                List.of(
                        "Attack with Colossal Dreadmaw.",
                        "Split the damage among the blockers.",
                        "Block in the AI's turn."),
                info.steps());
        assertEquals("The rest goes to the AI.", info.expect());
    }

    @Test
    void anOldFileWithoutLabelsIsAllGoal() {
        ScenarioInfo info = ScenarioGuide.parse(
                "block", List.of("# Declaring blockers: in the AI's next turn", "# its Hill Giant attacks.", "turn=3"));
        assertEquals("Declaring blockers: in the AI's next turn its Hill Giant attacks.", info.goal());
        assertEquals(List.of(), info.steps());
        assertNull(info.expect());
    }

    @Test
    void aMissingFileHasNoGuide() {
        assertNull(ScenarioGuide.read(Path.of("no-such-scenario.txt")));
    }
}
