import { describe, expect, it } from "vitest";
import { CARD_RATIO, handLayout } from "./handLayout.ts";

describe("handLayout", () => {
  it("puts 7 cards in one row on a wide, high window, capped at the largest size", () => {
    expect(handLayout(7, 2400, 900, 10, 260)).toEqual({ columns: 7, cardWidth: 260 });
  });

  it("uses the width of a wide, low window and keeps every card in it", () => {
    const { columns, cardWidth } = handLayout(7, 1200, 300, 10, 400);
    expect(columns).toBe(7);
    expect(cardWidth * CARD_RATIO).toBeLessThanOrEqual(300);
    expect(cardWidth * 7 + 6 * 10).toBeLessThanOrEqual(1200);
  });

  it("wraps into rows on a narrow window when that gives larger cards", () => {
    const { columns, cardWidth } = handLayout(7, 400, 800, 10, 400);
    expect(columns).toBeLessThan(7);
    const rows = Math.ceil(7 / columns);
    expect(cardWidth * columns + (columns - 1) * 10).toBeLessThanOrEqual(400);
    expect(cardWidth * CARD_RATIO * rows + (rows - 1) * 10).toBeLessThanOrEqual(800);
    expect(cardWidth).toBeGreaterThan((400 - 60) / 7);
  });

  it("fills the rows evenly when the height decides the size", () => {
    // Two rows are as high as the room allows; 4 + 3 and 5 + 2 give the same card, 4 + 3 looks calmer.
    expect(handLayout(7, 1400, 700, 10, 400)).toEqual({ columns: 4, cardWidth: 246 });
  });

  it("gives width 0 when there is no room instead of a negative size", () => {
    expect(handLayout(7, 0, 0, 10, 300).cardWidth).toBe(0);
  });
});
