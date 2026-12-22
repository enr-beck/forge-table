import { afterEach, describe, expect, it } from "vitest";
import {
  CARD_BACK_FRAMES,
  CARD_BACK_SYMBOLS,
  CARD_BACK_TINTS,
  CARD_BACKS,
  DEFAULT_BACK_LOOK,
  drawnCardBack,
  loadCardBack,
  parseCardBack,
  saveCardBack,
  wireCardBack,
} from "./cardBacks.ts";

afterEach(() => localStorage.clear());

describe("card backs (phases 045 and 062)", () => {
  it("every combination travels in an id the gateway accepts, and comes back the same", () => {
    for (const design of CARD_BACKS)
      for (const tint of CARD_BACK_TINTS)
        for (const symbol of CARD_BACK_SYMBOLS)
          for (const frame of CARD_BACK_FRAMES) {
            const id = wireCardBack({ design, tint, symbol, frame });
            expect(id).toMatch(/^[a-z0-9-]{1,32}$/);
            expect(parseCardBack(id)).toEqual({ design, tint, symbol, frame });
          }
  });

  it("an unchanged design keeps its id from before, unknown ids give the default", () => {
    expect(wireCardBack({ ...DEFAULT_BACK_LOOK, design: "five-colors" })).toBe("five-colors");
    for (const id of [null, undefined, "", "neon", "stars--neon--own--own", "stars--red--own--own--more"]) {
      expect(parseCardBack(id)).toEqual(DEFAULT_BACK_LOOK);
    }
  });

  it("is remembered", () => {
    const look = { design: "stars", tint: "red", symbol: "name", frame: "rich" } as const;
    saveCardBack(look);
    expect(loadCardBack()).toEqual(look);
  });

  it("matching the deck: one colour, a second one on the edge, then gold; silver without any", () => {
    const deck = (colors: string) => {
      const { tint, edge } = drawnCardBack({ ...DEFAULT_BACK_LOOK, tint: "deck" }, { colors, name: null });
      return [tint, edge];
    };
    expect(deck("")).toEqual(["silver", null]);
    expect(deck("G")).toEqual(["green", null]);
    expect(deck("WU")).toEqual(["white", "blue"]);
    expect(deck("WUB")).toEqual(["gold", null]);
    expect(drawnCardBack(DEFAULT_BACK_LOOK, { colors: "G", name: null }).tint).toBeNull();
  });

  it("the initial comes from the player's name, a star stands in for none", () => {
    const symbol = (name: string | null) =>
      drawnCardBack({ ...DEFAULT_BACK_LOOK, symbol: "name" }, { colors: "", name }).symbol;
    expect(symbol("enrico")).toEqual({ letter: "E" });
    expect(symbol("  ~örn")).toEqual({ letter: "Ö" });
    expect(symbol("…")).toBe("star");
    expect(symbol(null)).toBe("star");
  });
});
