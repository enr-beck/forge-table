import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { PhaseStopsPanel } from "./PhaseStopsPanel.tsx";

afterEach(cleanup);

describe("PhaseStopsPanel icons", () => {
  const icon = (name: string) =>
    screen.getByRole("button", { name: `Stop in your turn: ${name}` }).querySelector("svg")!;

  it("same symbol for both main phases, a different one for each combat step, coloured only when on", () => {
    render(
      <LocaleProvider value="en">
        <PhaseStopsPanel
          stops={{ ownTurn: ["MAIN1", "COMBAT_DAMAGE"], opponentTurn: [] }}
          currentPhase="MAIN1"
          yourTurn
          onToggle={() => {}}
        />
      </LocaleProvider>,
    );
    const [main1, main2] = [icon("Main phase 1"), icon("Main phase 2")];
    expect(main1.innerHTML).toBe(main2.innerHTML);
    expect(main1.classList.contains("phase-icon--main")).toBe(true);
    expect(main2.classList.contains("phase-icon--main")).toBe(false);

    const rows = [...document.querySelectorAll(".phase-stops__row")];
    const combat = rows.slice(3, 9).map((row) => row.querySelector("svg")!);
    expect(new Set(combat.map((svg) => svg.innerHTML)).size).toBe(6);
    expect(combat.map((svg) => svg.classList.contains("phase-icon--combat"))).toEqual([
      false,
      false,
      false,
      false,
      true,
      false,
    ]);
  });
});
