import type { CardState, GameState, PlayerState } from "@forge-table/protocol";

/**
 * Display helpers for Forge's strings. Formatting only – no card or rules logic.
 */

/** Forge sends the literal "no cost" for cards without a mana cost (e.g. lands). */
const FORGE_NO_COST = "no cost";

/** Mana cost as symbol list, e.g. "{2}{R}{R}" → ["2", "R", "R"]; empty for no cost. */
export function manaSymbols(manaCost: string | null): string[] {
  if (manaCost === null) return [];
  const cost = manaCost.trim();
  if (cost === "" || cost.toLowerCase() === FORGE_NO_COST) return [];
  const symbols = [...cost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1] ?? "");
  // Not in {X} notation: show Forge's text as one symbol rather than nothing.
  return symbols.length > 0 ? symbols : [cost];
}

/** Forge sends loyalty as a string; "" for non-planeswalkers. */
export function loyaltyText(loyalty: string | null): string | null {
  if (loyalty === null) return null;
  const l = loyalty.trim();
  return l === "" ? null : l;
}

/** Power/toughness as "2/2", or null if Forge sent none. */
export function powerToughness(card: CardState): string | null {
  if (card.power === null || card.toughness === null) return null;
  return `${card.power}/${card.toughness}`;
}

/** CSS class suffix for a mana symbol ("R" → "r", "2/W" → "multi", "3" → "generic"). */
export function manaSymbolClass(symbol: string): string {
  if (/^[WUBRGC]$/.test(symbol)) return symbol.toLowerCase();
  if (/^\d+$/.test(symbol) || symbol === "X") return "generic";
  return "multi";
}

/** Every card in the state that this player can see, by id (for previews and attachments). */
export function cardIndex(game: GameState | null): Map<number, CardState> {
  const index = new Map<number, CardState>();
  if (!game) return index;
  for (const p of game.players) {
    for (const zone of [p.hand, p.battlefield, p.graveyard, p.exile, p.command]) {
      for (const card of zone) index.set(card.id, card);
    }
  }
  return index;
}

/** Me and the opponent (first other player); null before the first state. */
/**
 * You and the other players. Opponents in turn order starting with the player after you (Forge lists the players in
 * seat order, which is the turn order), so the table shows them left to right as they will play (phase 047).
 */
export function seats(game: GameState): { me: PlayerState | null; opponents: PlayerState[] } {
  const index = game.players.findIndex((p) => p.id === game.youId);
  const me = index < 0 ? null : (game.players[index] ?? null);
  const opponents = index < 0 ? [...game.players] : [...game.players.slice(index + 1), ...game.players.slice(0, index)];
  return { me, opponents };
}

/**
 * The opponent shown large when there are several (phase 047): the one the player clicked (pinned), else the active
 * player, else the player Forge marks as chosen (e.g. the defender while you declare attackers), else the one shown
 * before. A player who is out of the game is large only when clicked.
 * Display only: which opponent is large never changes what the player can do.
 */
export function focusedOpponent(
  opponents: readonly PlayerState[],
  pinnedId: number | null,
  activeId: number | null,
  chosenPlayerId: number | null,
  previousId: number | null,
): PlayerState | null {
  const byId = (id: number | null) => (id === null ? undefined : opponents.find((p) => p.id === id));
  // A player who is out is large only when clicked.
  const inGame = (p: PlayerState | undefined) => (p?.out === false ? p : undefined);
  return (
    byId(pinnedId) ??
    inGame(byId(activeId)) ??
    inGame(byId(chosenPlayerId)) ??
    inGame(byId(previousId)) ??
    opponents.find((p) => !p.out) ??
    opponents[0] ??
    null
  );
}
