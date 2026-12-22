import { afterEach, describe, expect, it } from "vitest";
import { exportSettings, importSettings, SETTING_KEYS } from "./settingsTransfer.ts";

afterEach(() => localStorage.clear());

describe("settings as a file (phase 063)", () => {
  it("holds only what was changed, and never tokens, decks or the name", () => {
    localStorage.setItem("forge-table.sounds", "off");
    localStorage.setItem("forge-table.decks", "[]");
    localStorage.setItem("forge-table.playerName", "Sam");
    expect(JSON.parse(exportSettings())).toEqual({
      format: "forge-table-settings",
      version: 1,
      settings: { "forge-table.sounds": "off" },
    });
  });

  it("import replaces all settings, ignores other keys and values that are no text", () => {
    localStorage.setItem("forge-table.sounds", "off");
    const settings = { "forge-table.motion": "reduced", "forge-table.decks": "x", "forge-table.handZoom": 5 };
    expect(importSettings(JSON.stringify({ format: "forge-table-settings", version: 1, settings }))).toBe(true);
    expect(Object.fromEntries(Object.entries(localStorage))).toEqual({ "forge-table.motion": "reduced" });
  });

  it("refuses anything else and changes nothing", () => {
    localStorage.setItem("forge-table.sounds", "off");
    for (const text of ["", "null", "{}", '{"format":"forge-table-settings"}', '{"format":"other","settings":{}}']) {
      expect(importSettings(text)).toBe(false);
    }
    expect(localStorage.getItem("forge-table.sounds")).toBe("off");
  });

  it("every key once", () => {
    expect(new Set(SETTING_KEYS).size).toBe(SETTING_KEYS.length);
  });
});
