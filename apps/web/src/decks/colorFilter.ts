import type { DeckFacts } from "../game/reducer.ts";
/** Colour filter buttons, in Forge's letters (C = colourless). */
export const COLOR_LETTERS = ["W", "U", "B", "R", "G", "C"] as const;

/** Colour filter of a deck list (phase 035): letters from COLOR_LETTERS in that order ("" = no filter). */
export interface ColorFilterValue {
  readonly colors: string;
  /** false: the deck has every chosen colour (and maybe more); true: the deck has exactly the chosen colours. */
  readonly exact: boolean;
}

export const NO_COLOR_FILTER: ColorFilterValue = { colors: "", exact: false };

/** The selection with `letter` switched on or off, kept in COLOR_LETTERS order. */
export function toggleColor(colors: string, letter: string): string {
  return colors.includes(letter)
    ? colors.replace(letter, "")
    : COLOR_LETTERS.filter((l) => l === letter || colors.includes(l)).join("");
}

/**
 * Whether a deck with Forge's colours `deckColors` (letters of WUBRG, "" = colourless) passes the filter.
 * A colourless deck counts as having the colour C. Display only: the deck's colours are Forge's, from the gateway.
 */
export function matchesColors(deckColors: string, filter: ColorFilterValue): boolean {
  if (filter.colors === "") return true;
  const own = deckColors === "" ? "C" : deckColors;
  const wanted = COLOR_LETTERS.filter((c) => filter.colors.includes(c));
  if (!wanted.every((c) => own.includes(c))) return false;
  return !filter.exact || own.length === wanted.length;
}

/** Whether a deck passes the filters for format ("" = all) and colours. Without Forge's answer yet it does not. */
export function matchesDeckFilter(facts: DeckFacts | undefined, format: string, colors: ColorFilterValue): boolean {
  return (
    facts !== undefined && (format === "" || facts.formats.includes(format)) && matchesColors(facts.colors, colors)
  );
}
