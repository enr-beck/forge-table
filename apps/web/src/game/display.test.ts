import { describe, expect, it } from "vitest";
import type { CardState } from "@forge-table/protocol";
import { loyaltyText, manaSymbols, withAttachments } from "./display.ts";
import { fixtureState } from "../test/fixtures.ts";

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

  it("attachments follow their host", () => {
    const base = fixtureState.players[1]!.battlefield[0]!;
    const card = (id: number, attachedToId: number | null): CardState => ({ ...base, id, attachedToId });
    const order = withAttachments([card(2, 1), card(3, null), card(1, null)]).map((x) => [x.card.id, x.attached]);
    expect(order).toEqual([
      [3, false],
      [1, false],
      [2, true],
    ]);
  });
});
