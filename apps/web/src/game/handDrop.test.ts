import { describe, expect, it } from "vitest";
import { indexAfterMove, insertionGap } from "./handDrop.ts";

describe("dropping a card in the hand", () => {
  const apart = [0, 110, 220].map((left) => ({ left, right: left + 100 }));
  const overlapping = [0, 40, 80].map((left) => ({ left, right: left + 100 }));

  it("finds the gap nearest to the pointer, also before the first and after the last card", () => {
    expect([-5, 20, 80, 105, 130, 200, 300].map((x) => insertionGap(apart, x))).toEqual([0, 0, 1, 1, 1, 2, 3]);
  });

  it("counts only the visible part of overlapping cards", () => {
    expect([10, 30, 50, 70, 100, 170].map((x) => insertionGap(overlapping, x))).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it("turns the gap into Forge's index: the card is taken out first", () => {
    expect([0, 1, 2, 3].map((gap) => indexAfterMove(1, gap))).toEqual([0, 1, 1, 2]);
  });
});
