import { afterEach, describe, expect, it } from "vitest";
import {
  BACKGROUNDS_KEY,
  colorSlots,
  loadBackgroundsSetting,
  patternTile,
  saveBackgroundsSetting,
} from "./backgrounds.ts";

afterEach(() => localStorage.clear());

describe("colorSlots", () => {
  it("gives every colour an equal share of the width", () => {
    expect(colorSlots("R")).toEqual([{ color: "R", left: 0, center: 50 }]);
    expect(colorSlots("UR")).toEqual([
      { color: "U", left: 0, center: 25 },
      { color: "R", left: 50, center: 75 },
    ]);
  });

  it("no colours = the neutral one", () => {
    expect(colorSlots("").map((s) => s.color)).toEqual(["C"]);
  });
});

describe("patternTile", () => {
  it("has every colour equally often, on different places", () => {
    for (const colors of ["R", "UR", "WUB", "WUBG", "WUBRG"]) {
      const { width, height, signs } = patternTile(colors);
      for (const color of colors) {
        expect(signs.filter((s) => s.color === color)).toHaveLength(2 * colors.length);
      }
      expect(new Set(signs.map((s) => `${s.x} ${s.y}`)).size).toBe(signs.length);
      expect(signs.every((s) => s.x > 0 && s.x < width && s.y > 0 && s.y < height)).toBe(true);
    }
  });

  it("keeps equal colours apart from three colours on, also where the tile repeats", () => {
    for (const colors of ["WUB", "WUBG", "WUBRG"]) {
      const { width, height, signs } = patternTile(colors);
      const gap = (a: number, b: number, size: number) => Math.min(Math.abs(a - b), size - Math.abs(a - b));
      const nearEqual = signs.filter((a) =>
        signs.some(
          (b) => a !== b && a.color === b.color && Math.hypot(gap(a.x, b.x, width), gap(a.y, b.y, height)) < 100,
        ),
      );
      expect(nearEqual).toEqual([]);
    }
  });
});

describe("setting", () => {
  it("is landscapes by default and remembered", () => {
    expect(loadBackgroundsSetting()).toBe("landscapes");
    saveBackgroundsSetting("symbols");
    expect(loadBackgroundsSetting()).toBe("symbols");
  });

  it("understands the on / off of 0.1.0", () => {
    localStorage.setItem(BACKGROUNDS_KEY, "on");
    expect(loadBackgroundsSetting()).toBe("landscapes");
    localStorage.setItem(BACKGROUNDS_KEY, "off");
    expect(loadBackgroundsSetting()).toBe("off");
  });
});
