import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PHASE_STOPS, PHASE_STOPS_KEY, loadPhaseStops, savePhaseStops, togglePhaseStop } from "./phaseStops.ts";

afterEach(() => localStorage.clear());

describe("phase stops in browser storage", () => {
  it("default without stored value or with broken JSON", () => {
    expect(loadPhaseStops()).toEqual(DEFAULT_PHASE_STOPS);
    localStorage.setItem(PHASE_STOPS_KEY, "{not json");
    expect(loadPhaseStops()).toEqual(DEFAULT_PHASE_STOPS);
    localStorage.setItem(PHASE_STOPS_KEY, JSON.stringify({ ownTurn: "MAIN1" }));
    expect(loadPhaseStops()).toEqual(DEFAULT_PHASE_STOPS);
  });

  it("drops unknown phase names, keeps the rest", () => {
    localStorage.setItem(
      PHASE_STOPS_KEY,
      JSON.stringify({ ownTurn: ["MAIN1", "TEATIME", 3], opponentTurn: ["END_OF_TURN"] }),
    );
    expect(loadPhaseStops()).toEqual({ ownTurn: ["MAIN1"], opponentTurn: ["END_OF_TURN"] });
  });

  it("save and load round trip; toggle keeps turn order", () => {
    const stops = togglePhaseStop(togglePhaseStop(DEFAULT_PHASE_STOPS, "ownTurn", "UPKEEP"), "ownTurn", "MAIN1");
    expect(stops.ownTurn).toEqual(["UPKEEP", "MAIN2"]);
    savePhaseStops(stops);
    expect(loadPhaseStops()).toEqual(stops);
  });
});
