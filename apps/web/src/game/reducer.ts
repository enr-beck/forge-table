import type { GameState, RequestPayload, ServerMessage } from "@forge-table/protocol";
import { PROTOCOL_VERSION } from "@forge-table/protocol";

/**
 * Client state = a pure function of the server messages received so far plus a few
 * local events. No rules here: everything shown comes from Forge via the gateway.
 */

export type ConnectionStatus = "connecting" | "open" | "closed";

export interface PromptState {
  readonly text: string;
  readonly cardId: number | null;
}

export interface ButtonsState {
  readonly okLabel: string | null;
  readonly cancelLabel: string | null;
  readonly okEnabled: boolean;
  readonly cancelEnabled: boolean;
  readonly focusOk: boolean;
}

/** An open question from Forge. `submitted` = reply sent, waiting to see whether it was accepted. */
export interface OpenRequest {
  readonly requestId: number;
  readonly request: RequestPayload;
  readonly submitted: boolean;
  /** Text of the last `invalid_reply` error for this request, shown inside the dialog. */
  readonly error: string | null;
}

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
}

export interface ClientState {
  readonly connection: ConnectionStatus;
  /** Version the gateway announced in `welcome`, null before. */
  readonly serverProtocolVersion: number | null;
  /** True after `startVsAi` was sent, until reset. */
  readonly gameRequested: boolean;
  readonly game: GameState | null;
  readonly prompt: PromptState | null;
  readonly buttons: ButtonsState | null;
  readonly request: OpenRequest | null;
  readonly notices: readonly Notice[];
  readonly nextNoticeId: number;
  /** Set by `gameOver`; `winner` null = draw / unknown. */
  readonly gameOver: { readonly winner: string | null } | null;
  /** The connection closed while a game was running: that game is gone (no reconnect before phase 005). */
  readonly connectionLost: boolean;
}

export type ClientEvent =
  | { readonly type: "server"; readonly message: ServerMessage }
  | { readonly type: "connection"; readonly status: ConnectionStatus }
  | { readonly type: "gameRequested" }
  | { readonly type: "replySent"; readonly requestId: number }
  | { readonly type: "dismissNotice"; readonly id: number }
  /** Back to the start page (new game). */
  | { readonly type: "reset" };

/** At most this many notices are kept; older ones drop out. */
export const MAX_NOTICES = 5;

export const initialState: ClientState = {
  connection: "connecting",
  serverProtocolVersion: null,
  gameRequested: false,
  game: null,
  prompt: null,
  buttons: null,
  request: null,
  notices: [],
  nextNoticeId: 1,
  gameOver: null,
  connectionLost: false,
};

export function reducer(state: ClientState, event: ClientEvent): ClientState {
  switch (event.type) {
    case "server":
      return onServerMessage(state, event.message);
    case "connection": {
      const lost = event.status === "closed" && state.gameRequested && state.gameOver === null;
      return {
        ...state,
        connection: event.status,
        connectionLost: state.connectionLost || lost,
        request: event.status === "closed" ? null : state.request,
      };
    }
    case "gameRequested":
      return { ...state, gameRequested: true, connectionLost: false };
    case "replySent":
      if (state.request?.requestId !== event.requestId) {
        return state;
      }
      return { ...state, request: { ...state.request, submitted: true, error: null } };
    case "dismissNotice":
      return { ...state, notices: state.notices.filter((n) => n.id !== event.id) };
    case "reset":
      return { ...initialState, connection: state.connection, nextNoticeId: state.nextNoticeId };
  }
}

function onServerMessage(state: ClientState, message: ServerMessage): ClientState {
  switch (message.type) {
    case "welcome": {
      const next = { ...state, serverProtocolVersion: message.protocolVersion };
      if (message.protocolVersion !== PROTOCOL_VERSION) {
        return addNotice(next, {
          level: "error",
          source: "client",
          title: null,
          text: `${message.protocolVersion} ≠ ${PROTOCOL_VERSION}`,
          code: "protocol_mismatch",
        });
      }
      return next;
    }
    case "state":
      return { ...state, game: message.state };
    case "prompt":
      return { ...state, prompt: { text: message.text, cardId: message.cardId } };
    case "buttons":
      return {
        ...state,
        buttons: {
          okLabel: message.okLabel,
          cancelLabel: message.cancelLabel,
          okEnabled: message.okEnabled,
          cancelEnabled: message.cancelEnabled,
          focusOk: message.focusOk,
        },
      };
    case "request":
      return {
        ...state,
        request: { requestId: message.requestId, request: message.request, submitted: false, error: null },
      };
    case "requestCancelled":
      return state.request?.requestId === message.requestId ? { ...state, request: null } : state;
    case "notice":
      return addNotice(state, {
        level: message.level,
        source: "forge",
        title: message.title,
        text: message.text,
        code: null,
      });
    case "gameOver":
      return { ...state, gameOver: { winner: message.winner }, request: null, prompt: null, buttons: null };
    case "error":
      if (message.code === "invalid_reply" && state.request?.submitted) {
        return { ...state, request: { ...state.request, submitted: false, error: message.text } };
      }
      return addNotice(state, {
        level: "error",
        source: "gateway",
        title: null,
        text: message.text,
        code: message.code,
      });
    case "pong":
      return state;
    // Room messages (protocol 3): handled once the lobby is built (phase 005 web work package).
    case "joined":
    case "room":
    case "deckResult":
      return state;
  }
}

function addNotice(state: ClientState, notice: Omit<Notice, "id">): ClientState {
  const notices = [...state.notices, { ...notice, id: state.nextNoticeId }].slice(-MAX_NOTICES);
  return { ...state, notices, nextNoticeId: state.nextNoticeId + 1 };
}
