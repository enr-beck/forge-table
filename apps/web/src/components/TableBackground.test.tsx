import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { BackgroundMotif, BackgroundStyle } from "../game/backgrounds.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { PixelArt } from "./art/PixelArt.tsx";
import { GameTable } from "./GameTable.tsx";
import { TableBackground } from "./TableBackground.tsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function draw(colors: string, style: BackgroundStyle, motif: BackgroundMotif = "landscape") {
  return render(<TableBackground side="you" colors={colors} style={style} motif={motif} />).container;
}

const layers = (colors: string) =>
  [...draw(colors, "plain").querySelectorAll("[data-layer]")].map((l) => l.getAttribute("data-layer"));

describe("TableBackground", () => {
  it("uses the colours the gateway sent, for each half", () => {
    const { container } = renderIn(<GameTable game={fixtureState} prompt={null} buttons={null} onAction={() => {}} />);
    const colors = (side: string) => container.querySelector(`.table-bg--${side}`)?.getAttribute("data-colors");
    expect(colors("you")).toBe("UR");
    expect(colors("opponent")).toBe("G");
  });

  it("shows the colour's own landscape for one colour, the neutral one for none", () => {
    expect(draw("G", "plain").querySelector(".scene")?.classList).toContain("scene--g");
    cleanup();
    expect(draw("", "plain").querySelector(".scene")?.classList).toContain("scene--c");
  });

  it("builds one landscape from a part per colour, back to front", () => {
    expect(layers("UR")).toEqual(["mountains", "lake"]);
    cleanup();
    expect(layers("WUBRG")).toEqual(["sun", "mountains", "fields", "lake", "firs", "swamp"]);
  });

  it("shows a sign per colour", () => {
    const signs = [...draw("UR", "plain", "large").querySelectorAll("[data-color]")];
    expect(signs.map((s) => s.getAttribute("data-color"))).toEqual(["U", "R"]);
  });

  it("fills the half with a pattern of all colours", () => {
    const signs = [...draw("UR", "plain", "pattern").querySelectorAll("pattern [data-color]")];
    expect(new Set(signs.map((s) => s.getAttribute("data-color")))).toEqual(new Set(["U", "R"]));
  });

  describe.each([
    "woodblock",
    "pixels",
    "map",
    "glass",
    "stars",
    "papercut",
    "manuscript",
    "nouveau",
    "watercolor",
    "blueprint",
  ] as const)("%s", (style) => {
    it.each(["landscape", "large", "pattern"] as const)("%s: draws every deck, only with theme colours", (motif) => {
      const drawings = ["", "W", "U", "B", "R", "G", "UR", "WUBRG"].map((colors) => {
        const html = draw(colors, style, motif).querySelector(".art")?.innerHTML ?? "";
        cleanup();
        expect(html).toContain("var(--color-");
        expect(html).not.toMatch(/NaN|undefined|Infinity/);
        expect(html).not.toMatch(/(fill|stroke|stop-color)="(#|rgb)/);
        return html;
      });
      expect(new Set(drawings).size).toBe(drawings.length);
    });
  });

  it.each([
    "woodblock",
    "map",
    "glass",
    "stars",
    "papercut",
    "manuscript",
    "nouveau",
    "watercolor",
    "blueprint",
  ] as const)("%s: large signs one per colour, the pattern mixes them", (style) => {
    const signs = (motif: BackgroundMotif) => {
      const found = [...draw("UR", style, motif).querySelectorAll("[data-sign]")];
      cleanup();
      return found.map((s) => s.getAttribute("data-sign"));
    };
    expect(new Set(signs("large"))).toEqual(new Set(["U", "R"]));
    expect(new Set(signs("pattern"))).toEqual(new Set(["U", "R"]));
    expect(signs("pattern").length).toBeGreaterThan(40);
  });

  it.each(["map", "stars", "manuscript"] as const)("%s: signs only for the deck's colours", (look) => {
    const signs = [...draw("UR", look).querySelectorAll("[data-sign]")].map((s) => s.getAttribute("data-sign"));
    expect(new Set(signs)).toEqual(new Set(["U", "R"]));
  });

  it.each(["WG", "UBR", "WUBR", "WUBRG"])(
    "manuscript: every colour of %s gets the same share of the frame",
    (colors) => {
      const bands = [...draw(colors, "manuscript").querySelectorAll("[data-band]")];
      expect(bands.map((b) => b.getAttribute("data-band")).join("")).toBe(colors);
      for (const band of bands) {
        const widths = [...band.children].map((half) => parseFloat(half.getAttribute("width") ?? ""));
        expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(100 / colors.length);
      }
    },
  );

  it("pixel art: every pixel is filled", () => {
    const paths = [...render(<PixelArt colors="WUBRG" />).container.querySelectorAll("path")];
    const widths = paths.flatMap((p) =>
      [...(p.getAttribute("d") ?? "").matchAll(/h(\d+)v1/g)].map((m) => Number(m[1])),
    );
    expect(widths.reduce((a, b) => a + b, 0)).toBe(300 * 75);
  });

  it("draws the same picture every time", () => {
    const pixels = () => {
      const html = render(<PixelArt colors="BG" />).container.innerHTML;
      cleanup();
      return html;
    };
    expect(pixels()).toBe(pixels());
  });

  it("shows nothing when switched off", () => {
    expect(draw("UR", "off").querySelector(".table-bg")?.childElementCount).toBe(0);
  });
});
