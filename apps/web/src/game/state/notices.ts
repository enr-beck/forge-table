import type { BoardLimitKind } from "@forge-table/protocol";

/** A message for the notice area. `source` tells whether Forge or the gateway sent it. */
export interface Notice {
  readonly id: number;
  readonly level: "info" | "warning" | "error";
  readonly source: "forge" | "gateway" | "client";
  readonly title: string | null;
  /** Empty for Forge's "incorrect action" flash; the UI shows a generic text then. */
  readonly text: string;
  /** Gateway error code (type "error"), or a client-side code such as "protocol_mismatch". */
  readonly code: string | null;
  /** The board limit's warning (code "board_large"): the values for its text. */
  readonly board?: BoardSize;
}

/** A board too large for the gateway: what it counts, whose it is, and the limit (server message boardLimit). */
export interface BoardSize {
  readonly kind: BoardLimitKind;
  readonly playerName: string;
  readonly count: number;
  readonly limit: number;
}

/** At most this many notices are kept; older ones drop out. */
export const MAX_NOTICES = 5;

export interface NoticesPart {
  readonly notices: readonly Notice[];
  readonly nextNoticeId: number;
}

export const NO_NOTICES: NoticesPart = { notices: [], nextNoticeId: 1 };

export function addNotice<S extends NoticesPart>(state: S, notice: Omit<Notice, "id">): S {
  const notices = [...state.notices, { ...notice, id: state.nextNoticeId }].slice(-MAX_NOTICES);
  return { ...state, notices, nextNoticeId: state.nextNoticeId + 1 };
}
