import type { GameMode, Precon } from "@forge-table/protocol";

/** Modes in which Forge builds every player's deck (phase 073): there is no deck to choose. */
export type FixedDeckMode = "momirBasic" | "moJhoSto";
export type CommanderMode = Exclude<GameMode, "constructed" | FixedDeckMode>;

export function hasFixedDeck(mode: GameMode): mode is FixedDeckMode {
  return mode === "momirBasic" || mode === "moJhoSto";
}

/**
 * Forge's rules for the modes with a commander, as the gateway names them in the format lists (DeckFormats.COMMANDER,
 * BRAWL, OATHBREAKER, TINY_LEADERS): the format a deck of that mode must be legal in.
 */
export const MODE_FORMAT: Record<CommanderMode, string> = {
  commander: "Commander",
  brawl: "Brawl",
  oathbreaker: "Oathbreaker",
  tinyLeaders: "Tiny Leaders",
};

/**
 * Forge's decks for this mode (phase 039): those with a commander in Commander, the others in Constructed; in Brawl,
 * Oathbreaker and Tiny Leaders (phase 040, 043) those Forge finds legal there (none in Forge 2.0.16). Shared by the
 * start page and the room (the room got Forge's decks in a fix after phase 050). null = the list is not there yet.
 */
export function preconsForMode(precons: readonly Precon[] | null, mode: GameMode): readonly Precon[] | null {
  if (precons === null) return null;
  if (hasFixedDeck(mode)) return [];
  return precons.filter((p) =>
    mode === "constructed" || mode === "commander"
      ? p.commander === (mode === "commander")
      : p.formats.includes(MODE_FORMAT[mode]),
  );
}

/** The format the decks of a mode with a commander must be legal in; null in the other modes. */
export function commanderFormat(mode: GameMode): string | null {
  return mode === "constructed" || hasFixedDeck(mode) ? null : MODE_FORMAT[mode];
}
