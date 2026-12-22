import { afterEach, describe, expect, it } from "vitest";
import { clampOffset, loadOffset, NO_OFFSET, panelKey, resetPanelPositions, saveOffset } from "./panelPosition.ts";

afterEach(() => localStorage.clear());

const viewport = { left: 0, top: 0, width: 1000, height: 800 };

describe("panel positions", () => {
  it("saves and loads an offset, the default place removes it", () => {
    saveOffset("log", { x: -120, y: 40 });
    expect(loadOffset("log")).toEqual({ x: -120, y: 40 });
    saveOffset("log", NO_OFFSET);
    expect(localStorage.getItem(panelKey("log"))).toBeNull();
  });

  it("falls back to the default place for unreadable values", () => {
    localStorage.setItem(panelKey("stack"), "{nope");
    expect(loadOffset("stack")).toEqual(NO_OFFSET);
    localStorage.setItem(panelKey("stack"), JSON.stringify({ x: "1", y: 2 }));
    expect(loadOffset("stack")).toEqual(NO_OFFSET);
  });

  it("resets every panel and tells the ones on screen", () => {
    saveOffset("guide", { x: 10, y: 10 });
    saveOffset("question", { x: 5, y: 0 });
    let told = false;
    window.addEventListener("forge-table:panels-reset", () => (told = true), { once: true });
    resetPanelPositions();
    expect(loadOffset("guide")).toEqual(NO_OFFSET);
    expect(loadOffset("question")).toEqual(NO_OFFSET);
    expect(told).toBe(true);
  });

  it("keeps the panel inside its bounds", () => {
    const handle = { left: 700, top: 10, width: 200, height: 30 };
    // inside: unchanged
    expect(clampOffset({ x: 50, y: 20 }, NO_OFFSET, handle, viewport)).toEqual({ x: 50, y: 20 });
    // too far right and up: stops at the edges
    expect(clampOffset({ x: 500, y: -100 }, NO_OFFSET, handle, viewport)).toEqual({ x: 100, y: -10 });
    // measured at another offset: the handle's place counts from there
    expect(clampOffset({ x: -900, y: 0 }, { x: -100, y: 0 }, { ...handle, left: 600 }, viewport)).toEqual({
      x: -700,
      y: 0,
    });
  });

  it("puts a panel larger than its bounds at their left and top edge", () => {
    const panel = { left: 50, top: 100, width: 1200, height: 900 };
    expect(clampOffset({ x: 30, y: 30 }, NO_OFFSET, panel, viewport)).toEqual({ x: -50, y: -100 });
  });

  it("counts from the bounds' own place, e.g. the table below the header", () => {
    const table = { left: 0, top: 40, width: 1000, height: 700 };
    const panel = { left: 600, top: 50, width: 300, height: 200 };
    expect(clampOffset({ x: 0, y: -100 }, NO_OFFSET, panel, table)).toEqual({ x: 0, y: -10 });
    expect(clampOffset({ x: 0, y: 900 }, NO_OFFSET, panel, table)).toEqual({ x: 0, y: 490 });
  });
});
