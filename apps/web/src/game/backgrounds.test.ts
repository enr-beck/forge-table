import { afterEach, describe, expect, it } from "vitest";
import {
  seatLook,
  BACKGROUNDS_KEY,
  DEFAULT_LOOK,
  BRIGHTNESS_DEFAULT,
  BRIGHTNESS_KEY,
  brightnessShades,
  colorSlots,
  loadBackgroundsSetting,
  loadBrightness,
  patternTile,
  saveBackgroundsSetting,
  saveBrightness,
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

describe("background brightness", () => {
  it("is remembered; unusable values count as the default", () => {
    expect(loadBrightness()).toBe(BRIGHTNESS_DEFAULT);
    saveBrightness(0);
    expect(loadBrightness()).toBe(0);
    for (const bad of ["", "bright", "-5", "101"]) {
      localStorage.setItem(BRIGHTNESS_KEY, bad);
      expect(loadBrightness()).toBe(BRIGHTNESS_DEFAULT);
    }
  });

  it("takes the normal shade away above the middle and adds one below it", () => {
    expect(brightnessShades(50)).toEqual({ shade: 1, dim: 0 });
    expect(brightnessShades(75)).toEqual({ shade: 0.5, dim: 0 });
    expect(brightnessShades(100)).toEqual({ shade: 0, dim: 0 });
    expect(brightnessShades(0)).toEqual({ shade: 1, dim: 0.8 });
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
    expect(loadBackgroundsSetting()).toEqual(DEFAULT_LOOK);
    saveBackgroundsSetting({ style: "glass", motif: "pattern" });
    expect(loadBackgroundsSetting()).toEqual({ style: "glass", motif: "pattern" });
  });

  it("understands the on / off of 0.1.0", () => {
    localStorage.setItem(BACKGROUNDS_KEY, "on");
    expect(loadBackgroundsSetting()).toEqual(DEFAULT_LOOK);
    localStorage.setItem(BACKGROUNDS_KEY, "off");
    expect(loadBackgroundsSetting().style).toBe("off");
    localStorage.clear();
    localStorage.setItem(BACKGROUNDS_KEY, "symbols");
    expect(loadBackgroundsSetting()).toEqual({ style: "plain", motif: "large" });
    localStorage.setItem(BACKGROUNDS_KEY, "pattern");
    expect(loadBackgroundsSetting()).toEqual({ style: "plain", motif: "pattern" });
  });
});

describe("seatLook (phase 047)", () => {
  const own = { style: "woodblock", motif: "large" } as const;
  it("draws the other player's choice", () => {
    expect(seatLook({ style: "pixels", motif: "pattern" }, own)).toEqual({ style: "pixels", motif: "pattern" });
  });
  it("falls back to the own setting: none chosen, unknown ids, or own setting off", () => {
    expect(seatLook(null, own)).toBe(own);
    expect(seatLook({ style: "neon", motif: "pattern" }, own)).toBe(own);
    const off = { style: "off", motif: "landscape" } as const;
    expect(seatLook({ style: "pixels", motif: "pattern" }, off)).toBe(off);
  });
});
