import { afterEach, describe, expect, it } from "vitest";
import { BACKGROUNDS_KEY, loadBackgroundsSetting, OVERLAP, saveBackgroundsSetting, sceneSlots } from "./backgrounds.ts";

afterEach(() => localStorage.clear());

describe("sceneSlots", () => {
  it("one colour fills the half without fading", () => {
    expect(sceneSlots("R")).toEqual([{ color: "R", left: 0, width: 100, fadeLeft: false, fadeRight: false }]);
  });

  it("no colours = the neutral landscape", () => {
    expect(sceneSlots("").map((s) => s.color)).toEqual(["C"]);
  });

  it("several colours stand side by side, overlap and cover the whole width", () => {
    for (const colors of ["UR", "WUB", "WUBRG"]) {
      const slots = sceneSlots(colors);
      expect(slots.map((s) => s.color).join("")).toBe(colors);
      expect(slots[0]?.left).toBe(0);
      const last = slots.at(-1);
      expect((last?.left ?? 0) + (last?.width ?? 0)).toBeCloseTo(100);
      slots.slice(1).forEach((s, i) => {
        const before = slots[i];
        expect((before?.left ?? 0) + (before?.width ?? 0) - s.left).toBeCloseTo(OVERLAP);
        expect(s.fadeLeft && before?.fadeRight).toBe(true);
      });
    }
  });
});

describe("setting", () => {
  it("is on by default and remembered", () => {
    expect(loadBackgroundsSetting()).toBe(true);
    saveBackgroundsSetting(false);
    expect(localStorage.getItem(BACKGROUNDS_KEY)).toBe("off");
    expect(loadBackgroundsSetting()).toBe(false);
  });
});
