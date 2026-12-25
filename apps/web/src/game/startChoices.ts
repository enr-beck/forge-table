import type { ClientMessage } from "@forge-table/protocol";
import { readStored } from "../net/storage.ts";

/** localStorage keys of what was last entered on the start page. */
export const NAME_KEY = "forge-table.playerName";
export const DECK_KEY = "forge-table.deck";
export const AI_LEVEL_KEY = "forge-table.aiLevel";
export const PLAYERS_KEY = "forge-table.players";

export const START_KEYS: readonly string[] = [NAME_KEY, DECK_KEY, AI_LEVEL_KEY, PLAYERS_KEY];

/** The player name used last time in this browser, null when none was entered yet. */
export function storedPlayerName(): string | null {
  const name = readStored("local", NAME_KEY)?.trim() ?? "";
  return name === "" ? null : name;
}

export const PLAYER_COUNTS = [2, 3, 4] as const;

/** The number of players chosen last time in this browser (phase 050), 2 to 4. */
export function storedPlayers(): number {
  const stored = Number(readStored("local", PLAYERS_KEY));
  return PLAYER_COUNTS.find((n) => n === stored) ?? 2;
}

/** What the start page asks for: the room message plus the deck to send once the seat is ours. */
export interface StartRequest {
  readonly message: Extract<ClientMessage, { type: "createRoom" | "joinRoom" }>;
  readonly deck: string;
  /** vs AI: mark ready as soon as the deck is accepted, so the game starts right away. */
  readonly autoReady: boolean;
}
