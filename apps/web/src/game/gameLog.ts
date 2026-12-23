import type { CardState, GameState } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Forge's game log at the table (phase 036). The lines come from Forge as they are, already filtered for this
 * player by the gateway; here they are only made easier to read.
 */

/** localStorage key: whether the log panel is open ("on" / "off"; missing = closed). */
export const GAME_LOG_KEY = "forge-table.gameLog";

export function loadGameLogOpen(): boolean {
  return readStored("local", GAME_LOG_KEY) === "on";
}

export function saveGameLogOpen(open: boolean): void {
  writeStored("local", GAME_LOG_KEY, open ? "on" : "off");
}

/**
 * Forge's line without the card ids it puts after card names: "Grizzly Bears (57)" → "Grizzly Bears",
 * "Face-down card (H1)" → "Face-down card". Other numbers in parentheses stay.
 */
export function logText(text: string): string {
  return text.replace(/ \(H?\d+\)(?=[\s.,:;!\])]|$)/g, "");
}

/** The card with this id where the table shows it (any player's zones), or null. */
export function findCard(game: GameState, cardId: number | null): CardState | null {
  if (cardId === null) return null;
  for (const p of game.players) {
    for (const zone of [p.battlefield, p.hand, p.graveyard, p.exile, p.command]) {
      const card = zone.find((c) => c.id === cardId);
      if (card) return card;
    }
  }
  return null;
}

/** The names of all cards the table shows, each once, sorted. */
export function visibleNames(game: GameState): string[] {
  const names = new Set<string>();
  for (const p of game.players) {
    for (const zone of [p.battlefield, p.hand, p.graveyard, p.exile, p.command]) {
      for (const card of zone) if (card.name !== null) names.add(card.name);
    }
  }
  return [...names].sort();
}
