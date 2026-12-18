import { describe, expect, it } from "vitest";
import { loyaltyText, manaSymbols } from "./display.ts";

describe("display helpers", () => {
  it("Forge's 'no cost' shows no mana symbols", () => {
    expect(manaSymbols("no cost")).toEqual([]);
    expect(manaSymbols(null)).toEqual([]);
    expect(manaSymbols("{2}{R}{R}")).toEqual(["2", "R", "R"]);
  });

  it("empty loyalty is not shown", () => {
    expect(loyaltyText("")).toBeNull();
    expect(loyaltyText("3")).toBe("3");
  });
});
