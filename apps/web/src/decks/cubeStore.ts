import { readStored, writeStored } from "../net/storage.ts";
import { newDeckId } from "./deckStore.ts";

/** An own cube saved in this browser: a card list to draft from. The gateway reads the text like a deck's. */
export interface SavedCube {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  /** Milliseconds since 1970 of the last change. */
  readonly updatedAt: number;
}

export const CUBES_KEY = "forge-table.cubes";

function isSavedCube(value: unknown): value is SavedCube {
  if (typeof value !== "object" || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c["id"] === "string" &&
    typeof c["name"] === "string" &&
    typeof c["text"] === "string" &&
    typeof c["updatedAt"] === "number"
  );
}

/** All saved cubes by name. A broken entry is skipped, broken storage gives an empty list. */
export function loadCubes(): SavedCube[] {
  try {
    const parsed: unknown = JSON.parse(readStored("local", CUBES_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedCube).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

/** Replaces the cube with the same id, or adds it; without an id a new one. Returns the saved cube. */
export function saveCube(cube: { id: string | null; name: string; text: string }): SavedCube {
  const saved: SavedCube = { ...cube, id: cube.id ?? newDeckId(), updatedAt: Date.now() };
  write([...loadCubes().filter((c) => c.id !== saved.id), saved]);
  return saved;
}

export function deleteCube(id: string): void {
  write(loadCubes().filter((c) => c.id !== id));
}

function write(cubes: readonly SavedCube[]): void {
  writeStored("local", CUBES_KEY, JSON.stringify(cubes));
}
