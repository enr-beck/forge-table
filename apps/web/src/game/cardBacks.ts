import { readStored, writeStored } from "../net/storage.ts";

/**
 * Our own card back designs (phase 045), never the original card back. Each player chooses one for their own hidden
 * cards; the gateway shows the choice to everybody at the table, like sleeves. The ids go over the wire
 * (`setCardBack`, `SeatState.cardBack`), so keep them once released; an unknown id is drawn as the default.
 */
export const CARD_BACKS = ["classic", "woodblock", "stars", "manuscript", "five-colors", "plain"] as const;
export type CardBackDesign = (typeof CARD_BACKS)[number];
export const DEFAULT_CARD_BACK: CardBackDesign = "classic";

/** localStorage key of the setting "Card back". */
export const CARD_BACK_KEY = "forge-table.cardBack";

/** A known design for any id; null, unknown or missing ids give the default. */
export function cardBackDesign(id: string | null | undefined): CardBackDesign {
  return CARD_BACKS.find((d) => d === id) ?? DEFAULT_CARD_BACK;
}

export function loadCardBack(): CardBackDesign {
  return cardBackDesign(readStored("local", CARD_BACK_KEY));
}

export function saveCardBack(design: CardBackDesign): void {
  writeStored("local", CARD_BACK_KEY, design);
}
