package forgetable.gateway.protocol;

import java.util.List;

/**
 * What a test scenario is for (phase 059): the guide in the comment lines at the top of the start-state file
 * (FT_START_STATE). name = file name without ".txt"; goal = what the scenario is about; steps = what to do, in
 * order (may be empty); expect = what should happen, null when the file does not say. Mirrors ScenarioInfo in
 * messages.ts.
 */
public record ScenarioInfo(String name, String goal, List<String> steps, String expect) {}
