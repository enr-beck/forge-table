import { describe, expect, it } from "vitest";
import { matchesColors, NO_COLOR_FILTER, toggleColor } from "./colorFilter.ts";

describe("colour filter", () => {
  it("keeps the selection in WUBRGC order", () => {
    expect(toggleColor("", "G")).toBe("G");
    expect(toggleColor("G", "W")).toBe("WG");
    expect(toggleColor("WG", "C")).toBe("WGC");
    expect(toggleColor("WGC", "G")).toBe("WC");
  });

  it("matches decks with every chosen colour, or exactly those", () => {
    expect(matchesColors("UG", NO_COLOR_FILTER)).toBe(true);
    expect(matchesColors("UG", { colors: "G", exact: false })).toBe(true);
    expect(matchesColors("UG", { colors: "G", exact: true })).toBe(false);
    expect(matchesColors("UG", { colors: "UG", exact: true })).toBe(true);
    expect(matchesColors("G", { colors: "UG", exact: false })).toBe(false);
  });

  it("treats a colourless deck as colour C", () => {
    expect(matchesColors("", { colors: "C", exact: true })).toBe(true);
    expect(matchesColors("", { colors: "R", exact: false })).toBe(false);
    expect(matchesColors("R", { colors: "C", exact: false })).toBe(false);
  });
});
