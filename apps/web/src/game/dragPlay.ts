import type { CardState, ClientAction, EntityRef, GameState } from "@forge-table/protocol";
import type { PromptState, SelectionState } from "./reducer.ts";

/**
 * Drag & drop, shared by both halves of the table (GameTable owns it). A hand card:
 * - drop on your battlefield: play it (selectCard, same as a click)
 * - drop on a card or player: play it and remember that target (PendingTarget)
 * - drop on another of your hand cards: move it to that card's place (reorderHand, phase 048); every hand card can
 *   be dragged for this, also one Forge does not offer to play (then only the hand takes it)
 * While blockers are declared, one of your creatures: drop on an attacker = block it.
 * While attackers are declared, one of your creatures: drop on an opponent or their planeswalker or battle = attack
 * it (phase 050).
 */
export interface DragPlay {
  /** The hand card being dragged, or null. */
  readonly dragged: CardState | null;
  readonly start: (card: CardState, grab: Grab) => void;
  /** Drag a hand card that can only be moved within the hand, not played. */
  readonly startReorder: (card: CardState, grab: Grab) => void;
  /** The dragged hand card can only be moved within the hand (startReorder). */
  readonly reorderOnly: boolean;
  /** Drop the dragged hand card in the hand: it moves to this position (game/handDrop.ts). */
  readonly dropInHand: (index: number) => void;
  readonly end: () => void;
  readonly dropOnBattlefield: () => void;
  readonly dropOnTarget: (target: EntityRef) => void;
  /** Whether the dragged hand card may be dropped on this card or player (acceptsDrop). */
  readonly accepts: (target: EntityRef) => boolean;
  /** Creatures that can be dragged onto an attacker now (blockerCandidates). */
  readonly blockers: ReadonlySet<number>;
  /** Creatures that can be dragged onto an opponent, planeswalker or battle now (attackerCandidates, phase 050). */
  readonly attackers: ReadonlySet<number>;
  /** The creature being dragged to block or attack, or null. */
  readonly draggedCreature: CardState | null;
  readonly startCreatureDrag: (card: CardState, grab: Grab) => void;
  readonly dropOnAttacker: (attackerId: number) => void;
  /** The dragged creature attacks this player, planeswalker or battle (attackActions). */
  readonly dropOnDefender: (defender: EntityRef) => void;
  /** The card that left its place for the drag (phase 045): hidden there, its gap stays; null = none. */
  readonly liftedId: number | null;
}

/**
 * Where the card was grabbed, as a share of its width and height (0–1), so the dragged card hangs under the pointer
 * at the same spot (phase 045), whatever size it had in the hand or on the battlefield.
 */
export interface Grab {
  readonly x: number;
  readonly y: number;
}

/** The grab point of a pointer at (clientX, clientY) on a card drawn at `rect`; the middle if the card has no size. */
export function grabPoint(
  rect: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
): Grab {
  const share = (offset: number, size: number) => (size > 0 ? Math.min(1, Math.max(0, offset / size)) : 0.5);
  return { x: share(x - rect.left, rect.width), y: share(y - rect.top, rect.height) };
}

/**
 * Whether the dragged hand card may be dropped on this card or player (phase 047): only on the targets Forge named
 * for it in the selection (dropTargets). A card Forge named no targets for at all (modal spells, or it could not
 * tell) takes any card or player, as before; a card with an empty list takes none, only the battlefield.
 */
export function acceptsDrop(selection: SelectionState | null, cardId: number, target: EntityRef): boolean {
  const entry = selection?.dropTargets?.find((d) => d.cardId === cardId);
  if (entry === undefined) return true;
  return entry.targets.some((r) => r.kind === target.kind && r.id === target.id);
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

const NONE: ReadonlySet<number> = new Set();

/**
 * The creatures Forge marks as possible blockers while it asks for blocks; otherwise none. Forge's block prompt
 * is the one that marks an attacker as chosen on somebody else's turn and offers nothing to pick (targeting
 * prompts offer cards or players, or point at a card).
 */
export function blockerCandidates(
  game: GameState,
  selection: SelectionState | null,
  prompt: PromptState | null,
): ReadonlySet<number> {
  if (selection === null || game.phase !== "COMBAT_DECLARE_BLOCKERS" || game.activePlayerId === game.youId) return NONE;
  if (selection.cardIds.length > 0 || selection.targets.length > 0 || (prompt?.cardId ?? null) !== null) return NONE;
  const attackerChosen = selection.chosen.some(
    (c) => c.kind === "card" && game.combat?.attackers.some((a) => a.attackerId === c.id),
  );
  return attackerChosen ? new Set(selection.actionableIds) : NONE;
}

/**
 * The clicks that make a creature block an attacker: the attacker first (Forge then declares blockers for it),
 * then the creature. Nothing if it already blocks that attacker – the click would take the block back.
 */
export function blockActions(game: GameState, blockerId: number, attackerId: number): readonly ClientAction[] {
  const blocks = game.combat?.attackers.find((a) => a.attackerId === attackerId)?.blockerIds.includes(blockerId);
  if (blocks) return [];
  return [
    { kind: "selectCard", cardId: attackerId },
    { kind: "selectCard", cardId: blockerId },
  ];
}

/**
 * The creatures Forge offers as attackers while it asks you to declare them (phase 050): its actionable cards on your
 * battlefield while the buttons say "attack"; otherwise none.
 */
export function attackerCandidates(
  game: GameState,
  selection: SelectionState | null,
  attack: boolean,
): ReadonlySet<number> {
  if (!attack || selection === null) return NONE;
  const own = game.players.find((p) => p.id === game.youId)?.battlefield ?? [];
  return new Set(selection.actionableIds.filter((id) => own.some((c) => c.id === id)));
}

/**
 * The clicks that make a creature attack a player, planeswalker or battle (phase 050), the way Forge's attack prompt
 * takes them: the defender first (Forge makes it the one attacked next), then the creature. Nothing if it already
 * attacks that defender – the click would take the attack back. Forge refuses a defender it does not allow.
 */
export function attackActions(game: GameState, attackerId: number, defender: EntityRef): readonly ClientAction[] {
  const current = game.combat?.attackers.find((a) => a.attackerId === attackerId)?.defender;
  if (current?.kind === defender.kind && current.id === defender.id) return [];
  const pick: ClientAction =
    defender.kind === "player"
      ? { kind: "selectPlayer", playerId: defender.id }
      : { kind: "selectCard", cardId: defender.id };
  return [pick, { kind: "selectCard", cardId: attackerId }];
}
