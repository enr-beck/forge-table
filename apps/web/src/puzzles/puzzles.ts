import type { PuzzleInfo } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Forge's puzzles in the browser (phase 053): searching and filtering the gateway's list, and which puzzles this
 * browser has solved. Whether a puzzle is solved is Forge's verdict (you won the game); it is only remembered here.
 */

export const SOLVED_KEY = "forge-table.solvedPuzzles";

/** Forge's difficulty levels, easiest first; others (or none) sort after them. */
export const DIFFICULTIES = ["Common", "Uncommon", "Rare", "Mythic", "Special"] as const;

export function readSolved(): ReadonlySet<string> {
  try {
    const value: unknown = JSON.parse(readStored("local", SOLVED_KEY) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export function markSolved(id: string): void {
  const solved = readSolved();
  if (solved.has(id)) return;
  writeStored("local", SOLVED_KEY, JSON.stringify([...solved, id]));
}

/** Puzzles whose name or description contains every word of the query, of the difficulty ("" = all). */
export function searchPuzzles(
  puzzles: readonly PuzzleInfo[],
  query: string,
  difficulty: string,
  hideSolved: ReadonlySet<string> | null,
): PuzzleInfo[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return puzzles.filter((p) => {
    if (difficulty !== "" && p.difficulty !== difficulty) return false;
    if (hideSolved?.has(p.id)) return false;
    const text = `${p.name} ${p.description ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
