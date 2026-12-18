import type { CardState, ClientAction, EntityRef } from "@forge-table/protocol";
import type { SelectionState } from "./reducer.ts";

/**
 * Drag & drop of a hand card, shared by both halves of the table (GameTable owns it).
 * - drop on your battlefield: play it (selectCard, same as a click)
 * - drop on a card or player: play it and remember that target (PendingTarget)
 */
export interface DragPlay {
  /** The hand card being dragged, or null. */
  readonly dragged: CardState | null;
  start(card: CardState): void;
  end(): void;
  dropOnBattlefield(): void;
  dropOnTarget(target: EntityRef): void;
}

/** A target dropped on, waiting for Forge to ask for targets. Forgotten after `until` (ms). */
export interface PendingTarget {
  readonly spellId: number;
  readonly target: EntityRef;
  readonly until: number;
}

/** How long a dropped target waits for Forge's target prompt. */
export const PENDING_TARGET_MS = 10_000;

/**
 * What to do with a dropped target when Forge sends a new selection. Only Forge decides what is
 * legal: the target is sent only if Forge offers exactly it in the first selection that offers any
 * cards or players; otherwise it is forgotten and the normal prompt stays.
 * - done: forget the pending target now
 * - send: the click to send for it, or null
 */
export function resolvePendingTarget(
  pending: PendingTarget,
  selection: SelectionState | null,
  now: number,
): { readonly send: ClientAction | null; readonly done: boolean } {
  if (now > pending.until) return { send: null, done: true };
  if (selection === null) return { send: null, done: false };
  // Priority and mana payment offer no cards/players to pick: keep waiting.
  if (selection.cardIds.length === 0 && selection.targets.length === 0) return { send: null, done: false };
  const { kind, id } = pending.target;
  const same = (r: EntityRef) => r.kind === kind && r.id === id;
  if (selection.chosen.some(same)) return { send: null, done: true };
  const offered = kind === "card" ? selection.cardIds.includes(id) : selection.targets.some(same);
  if (!offered) return { send: null, done: true };
  const send: ClientAction =
    kind === "card"
      ? { kind: "selectCard", cardId: id }
      : kind === "player"
        ? { kind: "selectPlayer", playerId: id }
        : { kind: "selectStackItem", stackId: id };
  return { send, done: true };
}
