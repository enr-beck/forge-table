import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { BackgroundStyle } from "../game/backgrounds.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { GameTable } from "./GameTable.tsx";
import { TableBackground } from "./TableBackground.tsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function draw(colors: string, look: BackgroundStyle) {
  return render(<TableBackground side="you" colors={colors} look={look} />).container;
}

const layers = (colors: string) =>
  [...draw(colors, "landscapes").querySelectorAll("[data-layer]")].map((l) => l.getAttribute("data-layer"));

describe("TableBackground", () => {
  it("uses the colours the gateway sent, for each half", () => {
    const { container } = renderIn(
      <GameTable game={fixtureState} prompt={null} buttons={null} onAction={() => {}} onConcede={() => {}} />,
    );
    const colors = (side: string) => container.querySelector(`.table-bg--${side}`)?.getAttribute("data-colors");
    expect(colors("you")).toBe("UR");
    expect(colors("opponent")).toBe("G");
  });

  it("shows the colour's own landscape for one colour, the neutral one for none", () => {
    expect(draw("G", "landscapes").querySelector(".scene")?.classList).toContain("scene--g");
    cleanup();
    expect(draw("", "landscapes").querySelector(".scene")?.classList).toContain("scene--c");
  });

  it("builds one landscape from a part per colour, back to front", () => {
    expect(layers("UR")).toEqual(["mountains", "lake"]);
    cleanup();
    expect(layers("WUBRG")).toEqual(["sun", "mountains", "fields", "lake", "firs", "swamp"]);
  });

  it("shows a sign per colour", () => {
    const signs = [...draw("UR", "symbols").querySelectorAll("[data-color]")];
    expect(signs.map((s) => s.getAttribute("data-color"))).toEqual(["U", "R"]);
  });

  it("fills the half with a pattern of all colours", () => {
    const signs = [...draw("UR", "pattern").querySelectorAll("pattern [data-color]")];
    expect(new Set(signs.map((s) => s.getAttribute("data-color")))).toEqual(new Set(["U", "R"]));
  });

  it("shows nothing when switched off", () => {
    expect(draw("UR", "off").querySelector(".table-bg")?.childElementCount).toBe(0);
  });
});
