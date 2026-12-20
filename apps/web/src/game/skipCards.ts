import type { CardState, GameState } from "@forge-table/protocol";

/**
 * Cards the player skips for the rest of this turn (phase 047): a permanent whose ability can always be activated
 * (*Case of the Uneaten Feast*) makes Forge count it as something to do, so Forge's autoPass / autoEndMain never
 * come and every step stops. Forge's actionable list leaves mana abilities out; when every card in it is skipped,
 * the client passes as it does for autoPass / autoEndMain. Forgotten when the turn changes.
 */
export interface SkippedCards {
  readonly turn: number;
  readonly ids: ReadonlySet<number>;
}

export const NO_SKIPPED: SkippedCards = { turn: -1, ids: new Set() };

/** The cards skipped in this turn; an older turn's list counts as empty. */
export function skippedNow(skipped: SkippedCards, turn: number): ReadonlySet<number> {
  return skipped.turn === turn ? skipped.ids : NO_SKIPPED.ids;
}

export function addSkipped(skipped: SkippedCards, turn: number, cardId: number): SkippedCards {
  return { turn, ids: new Set([...skippedNow(skipped, turn), cardId]) };
}

export function removeSkipped(skipped: SkippedCards, turn: number, cardId: number): SkippedCards {
  return { turn, ids: new Set([...skippedNow(skipped, turn)].filter((id) => id !== cardId)) };
}

/** Whether something is left to do besides the skipped cards: false only if every actionable card is skipped. */
export function onlySkippedLeft(actionableIds: readonly number[], skipped: ReadonlySet<number>): boolean {
  return actionableIds.length > 0 && actionableIds.every((id) => skipped.has(id));
}

/**
 * The actionable cards the prompt box offers to skip: not hand cards (playing one is a decision, not a repeated
 * stop), in the order Forge lists them. Hidden cards have no name and are left out.
 */
export function skipOffers(game: GameState, actionableIds: readonly number[]): readonly CardState[] {
  const me = game.players.find((p) => p.id === game.youId);
  if (!me) return [];
  const zones = [me.battlefield, me.graveyard, me.exile, me.command];
  const out: CardState[] = [];
  for (const id of actionableIds) {
    const card = zones.flat().find((c) => c.id === id);
    if (card && card.name !== null && !out.some((c) => c.id === id)) out.push(card);
  }
  return out;
}
