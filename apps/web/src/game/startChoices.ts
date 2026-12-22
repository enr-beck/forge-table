import { readStored } from "../net/storage.ts";

/** localStorage keys of what was last entered on the start page. */
export const NAME_KEY = "forge-table.playerName";
export const DECK_KEY = "forge-table.deck";
export const AI_LEVEL_KEY = "forge-table.aiLevel";
export const MODE_KEY = "forge-table.mode";
export const PLAYERS_KEY = "forge-table.players";

export const START_KEYS: readonly string[] = [NAME_KEY, DECK_KEY, AI_LEVEL_KEY, MODE_KEY, PLAYERS_KEY];

/** The player name used last time in this browser, null when none was entered yet. */
export function storedPlayerName(): string | null {
  const name = readStored("local", NAME_KEY)?.trim() ?? "";
  return name === "" ? null : name;
}
