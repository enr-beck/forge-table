import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { renderIn } from "../test/render.tsx";
import { PhaseBar } from "./PhaseBar.tsx";

afterEach(cleanup);

function show(currentPhase: string, yourTurn: boolean | null) {
  renderIn(
    <PhaseBar
      turn={4}
      stops={{ ownTurn: ["MAIN1", "COMBAT_DAMAGE"], opponentTurn: [] }}
      currentPhase={currentPhase}
      yourTurn={yourTurn}
      onToggle={() => {}}
    />,
  );
}
const own = (phase: string) => screen.getByRole("button", { name: `Stop in your turn: ${phase}` });
const current = () => [...document.querySelectorAll("[aria-current]")].map((b) => b.getAttribute("aria-label"));

describe("PhaseBar", () => {
  it("same symbol for both main phases, a different one for each combat step, coloured only when on", () => {
    show("MAIN1", true);
    const icon = (phase: string) => own(phase).querySelector("svg")!;
    const [main1, main2] = [icon("Main phase 1"), icon("Main phase 2")];
    expect(main1.innerHTML).toBe(main2.innerHTML);
    expect(main1.classList.contains("phase-icon--main")).toBe(true);
    expect(main2.classList.contains("phase-icon--main")).toBe(false);

    const combat = [
      "Beginning of combat",
      "Declare attackers",
      "Declare blockers",
      "First strike damage",
      "Combat damage",
      "End of combat",
    ].map(icon);
    expect(new Set(combat.map((svg) => svg.innerHTML)).size).toBe(6);
    const coloured = combat.map((svg) => svg.classList.contains("phase-icon--combat"));
    expect(coloured).toEqual([false, false, false, false, true, false]);
  });

  it("highlights the current phase in the row of the player whose turn it is", () => {
    show("MAIN2", true);
    expect(current()).toEqual(["Stop in your turn: Main phase 2"]);
    cleanup();
    show("MAIN2", false);
    expect(current()).toEqual(["Stop in the opponent's turn: Main phase 2"]);
    cleanup();
    show("MAIN2", null);
    expect(current()).toEqual([]);
  });

  it("shows the turn number", () => {
    show("UPKEEP", true);
    expect(screen.getByText("Turn 4")).toBeDefined();
  });

  it("shows day or night, the storm count and an extra turn beside the turn number only when there is one (phase 050)", () => {
    show("MAIN1", true);
    expect(document.querySelectorAll(".phase-bar__state")).toHaveLength(0);
    cleanup();
    renderIn(
      <PhaseBar
        turn={4}
        stops={{ ownTurn: [], opponentTurn: [] }}
        currentPhase="MAIN1"
        yourTurn
        onToggle={() => {}}
        dayTime="night"
        stormCount={3}
        extraTurn
      />,
    );
    expect([...document.querySelectorAll(".phase-bar__state")].map((e) => e.textContent)).toEqual([
      "Extra turn",
      "☾ Night",
      "Storm 3",
    ]);
  });
});
