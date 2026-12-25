import { useState } from "react";

/** The two panels over the table that a button in the header hides and shows. */
export function useTablePanels() {
  // The guide of a test scenario (phase 059) is open at the start.
  const [scenarioOpen, setScenarioOpen] = useState(true);
  // The tutorial's notes (phase 080), shown until hidden.
  const [coachOpen, setCoachOpen] = useState(true);
  return { scenarioOpen, setScenarioOpen, coachOpen, setCoachOpen };
}

export type TablePanels = ReturnType<typeof useTablePanels>;
