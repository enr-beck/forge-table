import { describe, expect, it } from "vitest";
import { sampleDecks } from "./sampleDecks.ts";
import { groupByStyle, sampleStyle } from "./sampleStyles.ts";

describe("play styles of the sample decks", () => {
  it("every sample deck has one (add a new deck to STYLES in sampleStyles.ts)", () => {
    expect(sampleDecks.filter((d) => sampleStyle(d.id) === null).map((d) => d.id)).toEqual([]);
  });

  it("the groups hold every deck once", () => {
    const grouped = groupByStyle(sampleDecks).flatMap((g) => g.items);
    expect(grouped).toHaveLength(sampleDecks.length);
    expect(new Set(grouped)).toEqual(new Set(sampleDecks));
  });
});
