import { describe, expect, it } from "vitest";
import { legalityBatches, legalityKey, MAX_CHECK_CHARS } from "./deckLegality.ts";
import type { SavedDeck } from "./deckStore.ts";

const deck = (id: string, text: string): SavedDeck => ({ id, name: id, text, format: null, updatedAt: 1 });

describe("deck legality", () => {
  it("keys a deck by id and text, so only a changed list is asked again", () => {
    const a = deck("a", "4 Lightning Bolt\n56 Mountain");
    const renamed: SavedDeck = { ...a, name: "renamed", format: "Modern" };
    expect(legalityKey(a)).toBe(legalityKey(renamed));
    expect(legalityKey(a)).not.toBe(legalityKey({ ...a, text: "4 Lightning Bolt\n55 Mountain" }));
    expect(legalityKey(a)).not.toBe(legalityKey({ ...a, id: "b" }));
  });

  it("skips answered and asked decks and keeps each batch under the size limit", () => {
    const big = "x".repeat(MAX_CHECK_CHARS / 2 + 1);
    const decks = [deck("a", big), deck("b", big), deck("c", "1 Island"), deck("d", "1 Swamp"), deck("e", "1 Forest")];
    const answered = { [legalityKey(decks[3]!)]: { formats: ["Modern"], colors: "" } };
    const asked = new Set([legalityKey(decks[4]!)]);
    const batches = legalityBatches(decks, answered, asked);
    expect(batches.map((b) => b.map((d) => d.id.split(":")[0]))).toEqual([["a"], ["b", "c"]]);
    expect(batches[1]![1]).toEqual({ id: legalityKey(decks[2]!), deck: "1 Island" });
    expect(legalityBatches([deck("z", "x".repeat(MAX_CHECK_CHARS * 2))], {}, new Set())).toHaveLength(1);
  });
});
