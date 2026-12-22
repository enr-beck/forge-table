import { readStored, writeStored } from "../net/storage.ts";

/** Card size in the deck editor (search results and the deck's cards view). */
export type DeckCardSize = "small" | "large";

/** localStorage key of the card size; part of the personal profile (a preference, like the grouping). */
export const DECK_CARD_SIZE_KEY = "forge-table.deckCardSize";
/** localStorage key of the search half's share of the editor's height; this browser only (depends on the screen). */
export const DECK_EDITOR_SPLIT_KEY = "forge-table.deckEditorSplit";

/** The search half's share: from a fifth to four fifths; the default is the split before it could be moved. */
export const SPLIT_MIN = 0.2;
export const SPLIT_MAX = 0.8;
export const SPLIT_DEFAULT = 1 / 2.15;

/** Width of a card in rem for each size, as in app.css (.deck-editor__result .card); the gap between cards. */
export const CARD_WIDTH_REM: Readonly<Record<DeckCardSize, number>> = { small: 6.6, large: 9.9 };
export const CARD_GAP_REM = 0.4;

/** At least this many cards per search part; rounded up to full rows (owner: fewer cards to transfer). */
export const SEARCH_PART_MIN = 20;

export function loadDeckCardSize(): DeckCardSize {
  return readStored("local", DECK_CARD_SIZE_KEY) === "large" ? "large" : "small";
}

export function saveDeckCardSize(size: DeckCardSize): void {
  writeStored("local", DECK_CARD_SIZE_KEY, size);
}

export function clampSplit(share: number): number {
  return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, share));
}

export function loadDeckEditorSplit(): number {
  const stored = Number(readStored("local", DECK_EDITOR_SPLIT_KEY));
  return Number.isFinite(stored) && stored > 0 ? clampSplit(stored) : SPLIT_DEFAULT;
}

export function saveDeckEditorSplit(share: number): void {
  writeStored("local", DECK_EDITOR_SPLIT_KEY, clampSplit(share).toFixed(3));
}

/** How many cards of this width fit side by side in `width` pixels (as CSS grid's auto-fill counts); at least 1. */
export function columnsFor(width: number, cardWidth: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap) / (cardWidth + gap)));
}

/**
 * How many cards to ask for next so that, with those already shown, every row is full: at least SEARCH_PART_MIN more,
 * up to the end of a row. E.g. 16 columns: 32, then 32 more; after a change to 7 columns with 32 shown: 24.
 */
export function nextPart(shown: number, columns: number): number {
  const target = Math.ceil((shown + SEARCH_PART_MIN) / columns) * columns;
  return target - shown;
}
