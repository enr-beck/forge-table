import type { EntityRef, GameState } from "@forge-table/protocol";
import type { SelectionState } from "./reducer.ts";

/**
 * Arrows over the table, all taken from what Forge sent:
 * - target: a stack item to each of its targets (StackItemView)
 * - attack: an attacker to the player, planeswalker or battle it attacks (CombatView)
 * - block: a blocker to the attacker it blocks (CombatView)
 * - targeting: while a prompt points at a card (prompt.cardId), from that card to what is chosen so far
 */
export type ArrowKind = "target" | "attack" | "block" | "targeting";

export interface Arrow {
  readonly from: EntityRef;
  readonly to: EntityRef;
  readonly kind: ArrowKind;
}

/** DOM attribute value that identifies an element an arrow can start or end at, e.g. "card:12". */
export function refKey(ref: EntityRef): string {
  return `${ref.kind}:${ref.id}`;
}

export function tableArrows(game: GameState, selection: SelectionState | null, promptCardId: number | null): Arrow[] {
  const arrows: Arrow[] = [];
  for (const item of game.stack) {
    for (const to of item.targets) {
      arrows.push({ from: { kind: "stack", id: item.id }, to, kind: "target" });
    }
  }
  for (const a of game.combat?.attackers ?? []) {
    const attacker: EntityRef = { kind: "card", id: a.attackerId };
    if (a.defender !== null) arrows.push({ from: attacker, to: a.defender, kind: "attack" });
    for (const b of a.blockerIds) arrows.push({ from: { kind: "card", id: b }, to: attacker, kind: "block" });
  }
  if (promptCardId !== null && selection !== null) {
    const shown = new Set(selection.shownCards.map((c) => c.id)); // picked in the panel, not targeted on the table
    for (const to of selection.chosen) {
      if (to.kind === "card" && (to.id === promptCardId || shown.has(to.id))) continue;
      arrows.push({ from: { kind: "card", id: promptCardId }, to, kind: "targeting" });
    }
  }
  return arrows;
}
