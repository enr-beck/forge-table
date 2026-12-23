import { afterEach, describe, expect, it } from "vitest";
import { currentSeason, loadSeasonal, saveSeasonal, seasonOf } from "./season.ts";

afterEach(() => localStorage.clear());

describe("season", () => {
  it.each([
    ["2026-11-30", null],
    ["2026-12-01", "christmas"],
    ["2026-12-26", "christmas"],
    ["2026-12-27", "winter"],
    ["2026-12-30", "winter"],
    ["2026-12-31", "newyear"],
    ["2027-01-01", "newyear"],
    ["2027-01-02", "winter"],
    ["2028-02-29", "winter"],
    ["2027-03-01", null],
  ])("%s shows %s", (day, season) => {
    expect(seasonOf(new Date(`${day}T12:00:00`))).toBe(season);
  });

  it("shows another season when the address asks for it", () => {
    const summer = new Date("2027-07-01T12:00:00");
    expect(currentSeason(summer, "?season=newyear")).toBe("newyear");
    expect(currentSeason(summer, "?season=easter")).toBeNull();
    expect(currentSeason(summer, "")).toBeNull();
  });

  it("is on until switched off", () => {
    expect(loadSeasonal()).toBe(true);
    saveSeasonal(false);
    expect(loadSeasonal()).toBe(false);
  });
});
