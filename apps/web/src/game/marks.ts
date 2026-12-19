import type { CombatState, EntityRef } from "@forge-table/protocol";
import type { SelectionState } from "./reducer.ts";

/**
 * Highlights from Forge's selection and combat view. Display only: what is marked is exactly what
 * Forge reported, nothing is derived from rules.
 *
 * Card marks, strongest first:
 * - tip: the card of the tip the player asked for (not from the selection, see withTip)
 * - chosen: already picked in the current prompt (targets so far, attackers' defender, cards to discard …)
 * - autoTap: the Auto button would tap this mana source
 * - selectable: the current prompt accepts a click on it (selection.cardIds)
 * - actionable: something can be done with it now (playable card; while paying: usable mana source;
 *   while declaring attackers: possible attacker)
 */
export type CardMark = "tip" | "chosen" | "autoTap" | "selectable" | "actionable";

/** Players and stack items: offered as a target, or already chosen. */
export type TargetMark = "chosen" | "selectable";

export interface Marks {
  readonly card: (id: number) => CardMark | null;
  /**
   * Forge marks at least one card as usable or selectable right now, so your hand cards without a mark can be dimmed:
   * the contrast shows what you can do. False while nothing is marked (waiting, only OK/Cancel), so nothing is dimmed then.
   */
  readonly dimUnmarked: boolean;
  readonly player: (id: number) => TargetMark | null;
  readonly stack: (id: number) => TargetMark | null;
}

export const NO_MARKS: Marks = { card: () => null, dimUnmarked: false, player: () => null, stack: () => null };

export function selectionMarks(selection: SelectionState | null): Marks {
  if (selection === null) return NO_MARKS;
  const ids = (kind: EntityRef["kind"], refs: readonly EntityRef[]) =>
    new Set(refs.filter((r) => r.kind === kind).map((r) => r.id));
  const chosenCards = ids("card", selection.chosen);
  const autoTap = new Set(selection.autoTapIds);
  const selectable = new Set(selection.cardIds);
  const actionable = new Set(selection.actionableIds);
  const targetMark = (kind: "player" | "stack") => {
    const chosen = ids(kind, selection.chosen);
    const offered = ids(kind, selection.targets);
    return (id: number): TargetMark | null => (chosen.has(id) ? "chosen" : offered.has(id) ? "selectable" : null);
  };
  return {
    card: (id) =>
      chosenCards.has(id)
        ? "chosen"
        : autoTap.has(id)
          ? "autoTap"
          : selectable.has(id)
            ? "selectable"
            : actionable.has(id)
              ? "actionable"
              : null,
    dimUnmarked: actionable.size + selectable.size + autoTap.size > 0,
    player: targetMark("player"),
    stack: targetMark("stack"),
  };
}

/** The same marks, with the card of a tip on top. */
export function withTip(marks: Marks, cardId: number | null): Marks {
  return cardId === null ? marks : { ...marks, card: (id) => (id === cardId ? "tip" : marks.card(id)) };
}

export type CombatRole = "attacking" | "blocking";

/** Which cards attack or block, from Forge's combat view. */
export function combatRoles(combat: CombatState | null): ReadonlyMap<number, CombatRole> {
  const roles = new Map<number, CombatRole>();
  for (const a of combat?.attackers ?? []) {
    roles.set(a.attackerId, "attacking");
    for (const b of a.blockerIds) roles.set(b, "blocking");
  }
  return roles;
}
