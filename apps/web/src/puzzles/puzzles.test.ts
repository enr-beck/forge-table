import { afterEach, describe, expect, it } from "vitest";
import type { PuzzleInfo } from "@forge-table/protocol";
import { markSolved, readSolved, searchPuzzles, SOLVED_KEY } from "./puzzles.ts";

const puzzle = (
  id: string,
  name: string,
  difficulty: string | null,
  description: string | null = null,
): PuzzleInfo => ({
  id,
  name,
  difficulty,
  goal: "Win",
  turns: 1,
  description,
});

const list = [
  puzzle("PS_DOM1", "Possibility Storm - Dominaria #01", "Uncommon", "Win this turn."),
  puzzle("PP00", "Pauper Puzzles #00", "Rare", "Survive until your next turn."),
  puzzle("X", "No difficulty", null),
];

afterEach(() => localStorage.clear());

describe("puzzles", () => {
  it("searches name and description and filters by difficulty", () => {
    expect(searchPuzzles(list, "", "", null).map((p) => p.id)).toEqual(["PS_DOM1", "PP00", "X"]);
    expect(searchPuzzles(list, "storm dominaria", "", null).map((p) => p.id)).toEqual(["PS_DOM1"]);
    expect(searchPuzzles(list, "survive", "", null).map((p) => p.id)).toEqual(["PP00"]);
    expect(searchPuzzles(list, "", "Rare", null).map((p) => p.id)).toEqual(["PP00"]);
    expect(searchPuzzles(list, "", "", new Set(["PP00"])).map((p) => p.id)).toEqual(["PS_DOM1", "X"]);
  });

  it("remembers solved puzzles in this browser", () => {
    expect(readSolved().size).toBe(0);
    markSolved("PP00");
    markSolved("PP00");
    expect([...readSolved()]).toEqual(["PP00"]);
    localStorage.setItem(SOLVED_KEY, "not json");
    expect(readSolved().size).toBe(0);
  });
});
