import { readStored, writeStored } from "../net/storage.ts";

/** Card size in the deck editor (search results and the deck's cards view). */
export type DeckCardSize = "small" | "large";

/** localStorage key of the card size; part of the personal profile (a preference, like the grouping). */
export const DECK_CARD_SIZE_KEY = "forge-table.deckCardSize";
/** localStorage key of the search half's share of the editor's height; this browser only (depends on the screen). */
export const DECK_EDITOR_SPLIT_KEY = "forge-table.deckEditorSplit";

/** localStorage key of the filter bar ("open" or "closed"); this browser only (depends on the screen). */
export const DECK_FILTERS_KEY = "forge-table.deckFilters";
/** Windows where the open filter bar leaves room for a whole row of results: there it is open at first. */
const FILTERS_FIT = "(min-width: 50rem) and (min-height: 52.5rem)";

/** The search half's share: from a fifth to four fifths; the default is the split before it could be moved. */
export const SPLIT_MIN = 0.2;
export const SPLIT_MAX = 0.8;
export const SPLIT_DEFAULT = 1 / 2.15;

/** Width of a card in rem for each size, as in app.css (.deck-editor__result .card); the gap between cards. */
export const CARD_WIDTH_REM: Readonly<Record<DeckCardSize, number>> = { small: 6.6, large: 9.9 };
export const CARD_HEIGHT_REM: Readonly<Record<DeckCardSize, number>> = { small: 9.24, large: 13.86 };
export const CARD_GAP_REM = 0.4;

/** Cards per page where the editor is not as high as the window (narrow or low windows): whole rows of at least this. */
export const SEARCH_PART_MIN = 20;
/** The layout in which the editor fills the window and the search half has a height of its own (app.css). */
export const FITTED_LAYOUT = "(min-width: 50rem) and (min-height: 38rem)";

export function loadDeckCardSize(): DeckCardSize {
  return readStored("local", DECK_CARD_SIZE_KEY) === "large" ? "large" : "small";
}

export function saveDeckCardSize(size: DeckCardSize): void {
  writeStored("local", DECK_CARD_SIZE_KEY, size);
}

export function loadDeckFiltersOpen(): boolean {
  const stored = readStored("local", DECK_FILTERS_KEY);
  if (stored === "open" || stored === "closed") return stored === "open";
  // The tests' DOM has no matchMedia.
  return typeof window.matchMedia === "function" && window.matchMedia(FILTERS_FIT).matches;
}

export function saveDeckFiltersOpen(open: boolean): void {
  writeStored("local", DECK_FILTERS_KEY, open ? "open" : "closed");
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

/** How many rows of cards fit one above the other in `height` pixels; at least 1. */
export function rowsFor(height: number, cardHeight: number, gap: number): number {
  return Math.max(1, Math.floor((height + gap) / (cardHeight + gap)));
}

/**
 * Cards per page of search results: what fits into the search half (fitted layout), otherwise whole rows of at least
 * SEARCH_PART_MIN cards.
 */
export function pageSize(columns: number, rows: number, fitted: boolean): number {
  return columns * (fitted ? rows : Math.ceil(SEARCH_PART_MIN / columns));
}

/**
 * How many cards to ask for next: up to the end of the next page, so every page is full. E.g. pages of 32: 32, then 32
 * more; with 40 shown after the window grew to pages of 48: 8, which fills the first page.
 */
export function nextPart(shown: number, perPage: number): number {
  return Math.ceil((shown + 1) / perPage) * perPage - shown;
}
