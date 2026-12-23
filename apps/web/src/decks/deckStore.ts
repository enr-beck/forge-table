import { readStored, writeStored } from "../net/storage.ts";

/** A deck saved in this browser (phase 016). The deck itself is the plain text list the gateway reads. */
export interface SavedDeck {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  /** Format to check the deck against (Forge's name, e.g. "Modern"); null = none. */
  readonly format: string | null;
  /** The player's own notes, e.g. how to play the deck (phase 044); missing in decks saved before. */
  readonly notes?: string;
  /** Name of the card whose artwork the player chose for the deck lists (phase 086); missing = chosen by itself. */
  readonly art?: string;
  /** Milliseconds since 1970 of the last change. */
  readonly updatedAt: number;
}

export const DECKS_KEY = "forge-table.decks";

function isSavedDeck(value: unknown): value is SavedDeck {
  if (typeof value !== "object" || value === null) return false;
  const d = value as Record<string, unknown>;
  return (
    typeof d["id"] === "string" &&
    typeof d["name"] === "string" &&
    typeof d["text"] === "string" &&
    (d["format"] === null || typeof d["format"] === "string") &&
    (d["notes"] === undefined || typeof d["notes"] === "string") &&
    (d["art"] === undefined || typeof d["art"] === "string") &&
    typeof d["updatedAt"] === "number"
  );
}

/** All saved decks, newest change first. A broken entry is skipped, broken storage gives an empty list. */
export function loadDecks(): SavedDeck[] {
  const raw = readStored("local", DECKS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedDeck).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveDecks(decks: readonly SavedDeck[]): void {
  writeStored("local", DECKS_KEY, JSON.stringify(decks));
}

/** Replaces the deck with the same id, or adds it. */
export function upsertDeck(decks: readonly SavedDeck[], deck: SavedDeck): SavedDeck[] {
  const rest = decks.filter((d) => d.id !== deck.id);
  return [deck, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function removeDeck(decks: readonly SavedDeck[], id: string): SavedDeck[] {
  return decks.filter((d) => d.id !== id);
}

export function newDeckId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newDeck(name: string, text = "", format: string | null = null, now = Date.now()): SavedDeck {
  return { id: newDeckId(), name, text, format, updatedAt: now };
}
