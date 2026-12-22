import { describe, expect, it } from "vitest";
import { columnsFor, nextPart } from "./deckEditorView.ts";

describe("deck editor search parts", () => {
  it("counts the cards per row as the grid does", () => {
    // 6.6rem cards with 0.4rem gaps at 16 px: 105.6 px + 6.4 px.
    expect(columnsFor(1786, 105.6, 6.4)).toBe(16);
    expect(columnsFor(50, 105.6, 6.4)).toBe(1);
  });

  it("asks for whole rows of at least 20 cards, and fills a row left open after a resize", () => {
    expect(nextPart(0, 16)).toBe(32);
    expect(nextPart(32, 16)).toBe(32);
    expect(nextPart(0, 5)).toBe(20);
    expect(nextPart(32, 7)).toBe(24);
    expect(nextPart(0, 1)).toBe(20);
  });
});
