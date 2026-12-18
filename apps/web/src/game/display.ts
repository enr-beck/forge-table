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
export function seats(game: GameState): { me: PlayerState | null; opponent: PlayerState | null } {
  const me = game.players.find((p) => p.id === game.youId) ?? null;
  const opponent = game.players.find((p) => p.id !== game.youId) ?? null;
  return { me, opponent };
}

/**
 * Battlefield order for display: every card followed by the cards attached to it.
 * Cards attached to something not on this battlefield stay in their own place.
 */
export function withAttachments(cards: readonly CardState[]): { card: CardState; attached: boolean }[] {
  const ids = new Set(cards.map((c) => c.id));
  const byHost = new Map<number, CardState[]>();
  for (const c of cards) {
    if (c.attachedToId !== null && ids.has(c.attachedToId)) {
      const list = byHost.get(c.attachedToId) ?? [];
      list.push(c);
      byHost.set(c.attachedToId, list);
    }
  }
  const out: { card: CardState; attached: boolean }[] = [];
  const visit = (card: CardState, attached: boolean, depth: number) => {
    out.push({ card, attached });
    if (depth > 5) return; // guard against odd cycles
    for (const child of byHost.get(card.id) ?? []) visit(child, true, depth + 1);
  };
  for (const c of cards) {
    if (c.attachedToId === null || !ids.has(c.attachedToId)) visit(c, false, 0);
  }
  return out;
}
