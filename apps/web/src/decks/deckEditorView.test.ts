import { describe, expect, it } from "vitest";
import { columnsFor, nextPart, pageSize, rowsFor } from "./deckEditorView.ts";

describe("deck editor search parts", () => {
  it("counts the cards per row as the grid does", () => {
    // 6.6rem cards with 0.4rem gaps at 16 px: 105.6 px + 6.4 px.
    expect(columnsFor(1786, 105.6, 6.4)).toBe(16);
    expect(columnsFor(50, 105.6, 6.4)).toBe(1);
  });

  it("a page is what fits into the search half, otherwise whole rows of at least 20", () => {
    expect(rowsFor(400, 147.84, 6.4)).toBe(2);
    expect(rowsFor(10, 147.84, 6.4)).toBe(1);
    expect(pageSize(16, 3, true)).toBe(48);
    expect(pageSize(16, 3, false)).toBe(32);
    expect(pageSize(1, 1, false)).toBe(20);
  });

  it("asks for cards up to the end of the next page, so every page is full", () => {
    expect(nextPart(0, 32)).toBe(32);
    expect(nextPart(32, 32)).toBe(32);
    expect(nextPart(40, 48)).toBe(8);
    expect(nextPart(48, 48)).toBe(48);
  });
});
