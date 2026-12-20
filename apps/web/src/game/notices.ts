import type { GameState } from "@forge-table/protocol";

/** How long a notice stays (ms) if the player does nothing. */
export const NOTICE_MS = 2500;

export type NoticeKind = "yourTurn" | "respond";

/**
 * The notice the table should show now (phase 047), with a key that changes once per occasion, or null.
 * - yourTurn: your turn has begun (once per turn).
 * - respond: you have priority while an opponent's spell or ability is on top of the stack, and the client is not
 *   about to pass for you (once per stack item).
 */
export function noticeFor(
  game: GameState,
  hasPriority: boolean,
  autoPassing: boolean,
): { readonly kind: NoticeKind; readonly key: string } | null {
  const top = game.stack[0];
  if (hasPriority && !autoPassing && top !== undefined && top.controllerId !== game.youId) {
    return { kind: "respond", key: `respond:${top.id}` };
  }
  if (game.youId !== null && game.activePlayerId === game.youId && game.turn > 0) {
    return { kind: "yourTurn", key: `turn:${game.turn}` };
  }
  return null;
}
