import { describe, expect, it } from "vitest";
import { GAP_PX, placeBubble, union } from "./placement.ts";

const window = { width: 1000, height: 800 };
const note = { width: 200, height: 100 };

describe("placeBubble", () => {
  it("stands above the target, centred on it", () => {
    expect(placeBubble({ left: 400, top: 500, width: 100, height: 100 }, note, window)).toEqual({
      left: 350,
      top: 500 - GAP_PX - 100,
    });
  });

  it("goes below, right or left where there is no room above", () => {
    expect(placeBubble({ left: 400, top: 0, width: 100, height: 100 }, note, window).top).toBe(100 + GAP_PX);
    const tall = { top: 0, width: 100, height: 800 };
    expect(placeBubble({ left: 0, ...tall }, note, window).left).toBe(100 + GAP_PX);
    expect(placeBubble({ left: 900, ...tall }, note, window).left).toBe(900 - GAP_PX - 200);
  });

  it("stays inside the window, and in its middle without a target", () => {
    expect(placeBubble({ left: 0, top: 500, width: 20, height: 20 }, note, window).left).toBe(GAP_PX);
    expect(placeBubble(null, note, window)).toEqual({ left: 400, top: 350 });
    expect(placeBubble({ left: 0, top: 0, ...window }, note, window)).toEqual({ left: 400, top: 350 });
  });
});

describe("union", () => {
  it("is the smallest box around all", () => {
    expect(
      union([
        { left: 10, top: 20, width: 10, height: 10 },
        { left: 50, top: 5, width: 10, height: 10 },
      ]),
    ).toEqual({ left: 10, top: 5, width: 50, height: 25 });
    expect(union([])).toBeNull();
  });
});
