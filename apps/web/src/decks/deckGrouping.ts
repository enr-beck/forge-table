import { readStored, writeStored } from "../net/storage.ts";

/** How the deck editor's cards view groups the spells (phase 069): rows by card type, columns by mana value. */
export interface DeckGrouping {
  readonly type: boolean;
  readonly mana: boolean;
}

/** localStorage key ("type", "mana", "type+mana" or "none"; missing = by mana value only). */
export const DECK_GROUPING_KEY = "forge-table.deckGrouping";

export function loadDeckGrouping(): DeckGrouping {
  const stored = (readStored("local", DECK_GROUPING_KEY) ?? "mana").split("+");
  return { type: stored.includes("type"), mana: stored.includes("mana") };
}

export function saveDeckGrouping({ type, mana }: DeckGrouping): void {
  const on = [...(type ? ["type"] : []), ...(mana ? ["mana"] : [])];
  writeStored("local", DECK_GROUPING_KEY, on.length > 0 ? on.join("+") : "none");
}
