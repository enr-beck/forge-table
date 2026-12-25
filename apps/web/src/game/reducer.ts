import type { DraftLog, PuzzleInfo, ScenarioInfo, ServerMessage } from "@forge-table/protocol";
import { PROTOCOL_VERSION } from "@forge-table/protocol";
import { EMPTY_EDITOR, onDeckEditorMessage, type DeckEditorState } from "./state/deckEditor.ts";
import { DRAFT_SESSION_ERRORS, NO_DRAFT, onDraftMessage, type DraftPart } from "./state/draft.ts";
import { NO_GAME, onGameMessage, type GamePart } from "./state/game.ts";
import { addNotice, NO_NOTICES, type NoticesPart } from "./state/notices.ts";
import { NO_ROOM, onRoomMessage, SESSION_ERRORS, type RoomPart } from "./state/room.ts";

/**
 * Client state = a pure function of the server messages received so far plus a few
 * local events. No rules here: everything shown comes from Forge via the gateway.
 *
 * Each subject has its file in `state/` with its types, its empty state and its messages; here they are put together,
 * with the events and errors that concern several of them.
 */

export type * from "./state/notices.ts";
export type * from "./state/game.ts";
export type * from "./state/room.ts";
export type * from "./state/draft.ts";
export type * from "./state/deckEditor.ts";
export { MAX_NOTICES } from "./state/notices.ts";
export { drawOfferToAnswer } from "./state/game.ts";
export { disconnectedOpponents, SESSION_ERRORS } from "./state/room.ts";
export { DRAFT_SESSION_ERRORS } from "./state/draft.ts";

export type ConnectionStatus = "connecting" | "open" | "closed";

export interface ClientState extends NoticesPart, RoomPart, GamePart, DraftPart {
  readonly connection: ConnectionStatus;
  /** The test scenario the gateway offers (phase 059, `welcome`), null on a normal gateway. */
  readonly serverScenario: ScenarioInfo | null;
  /** The gateway offers a list of test scenarios (phase 066, `welcome`); never when hosting. */
  readonly scenariosOffered: boolean;
  /** That list as last sent; null = not asked yet. */
  readonly scenarios: readonly ScenarioInfo[] | null;
  /** Forge's puzzles (answer to getPuzzles, phase 053); null until asked. */
  readonly puzzles: readonly PuzzleInfo[] | null;
  /** Forge's answers for the deck editor (phase 016); kept when going back to the start page. */
  readonly deckEditor: DeckEditorState;
}

export type ClientEvent =
  | { readonly type: "server"; readonly message: ServerMessage }
  | { readonly type: "connection"; readonly status: ConnectionStatus }
  /** createRoom or joinRoom was sent. */
  | { readonly type: "entering" }
  | { readonly type: "replySent"; readonly requestId: number }
  /** Forge's prompt was answered (ok, cancel, pass): no tips until it asks again. */
  | { readonly type: "promptAnswered" }
  | { readonly type: "dismissNotice"; readonly id: number }
  /** Back to the start page (new game). */
  | { readonly type: "reset" }
  /** createDraft or joinDraft was sent. */
  | { readonly type: "draftEntering" }
  /** A drafted match is over: back to the draft, which stays. */
  | { readonly type: "leaveMatch" }
  /** "Next game" was sent between the games of a match. */
  | { readonly type: "nextGameSent" }
  /** Left the draft (or its seat was lost): back to the start page. */
  | { readonly type: "leaveDraft" }
  /** replayDraft was sent with this log. */
  | { readonly type: "replayRequested"; readonly log: DraftLog }
  /** The replay was closed: back to the start page. */
  | { readonly type: "closeReplay" };

export const initialState: ClientState = {
  ...NO_NOTICES,
  ...NO_ROOM,
  ...NO_GAME,
  ...NO_DRAFT,
  connection: "connecting",
  serverScenario: null,
  scenariosOffered: false,
  scenarios: null,
  puzzles: null,
  deckEditor: EMPTY_EDITOR,
};

/** Back on the start page: no room, game or draft. What the gateway answered about its lists and decks stays. */
function startPage(state: ClientState): ClientState {
  return {
    ...initialState,
    connection: state.connection,
    nextNoticeId: state.nextNoticeId,
    serverScenario: state.serverScenario,
    scenariosOffered: state.scenariosOffered,
    scenarios: state.scenarios,
    puzzles: state.puzzles,
    draftSets: state.draftSets,
    deckEditor: state.deckEditor,
  };
}

export function reducer(state: ClientState, event: ClientEvent): ClientState {
  switch (event.type) {
    case "server":
      return onServerMessage(state, event.message);
    case "connection":
      // A closed connection does not end the game: the client resumes its seat after reconnecting,
      // and the gateway sends state, prompt, buttons and any open request again.
      return {
        ...state,
        connection: event.status,
        entering: event.status === "closed" ? false : state.entering,
        request: event.status === "closed" ? null : state.request,
      };
    case "entering":
      return { ...state, entering: true, sessionLost: null };
    case "replySent":
      if (state.request?.requestId !== event.requestId) {
        return state;
      }
      return { ...state, request: { ...state.request, submitted: true, error: null } };
    case "promptAnswered":
      return state.canTip || state.tip ? { ...state, canTip: false, tip: null } : state;
    case "dismissNotice":
      return { ...state, notices: state.notices.filter((n) => n.id !== event.id) };
    case "reset":
      return startPage(state);
    case "draftEntering":
      return { ...state, draftEntering: true, sessionLost: null };
    case "leaveMatch":
      return { ...state, ...NO_ROOM, ...NO_GAME, sessionLost: state.sessionLost };
    case "nextGameSent":
      return state.gameOver ? { ...state, gameOver: { ...state.gameOver, nextGameSent: true } } : state;
    case "leaveDraft":
      return { ...state, draft: null, draftEntering: false, deckResult: null };
    case "replayRequested":
      return { ...state, replay: { log: event.log, replay: null } };
    case "closeReplay":
      return { ...state, replay: null };
  }
}

function onServerMessage(state: ClientState, message: ServerMessage): ClientState {
  switch (message.type) {
    case "welcome": {
      const next = {
        ...state,
        serverScenario: message.scenario ?? null,
        scenariosOffered: message.scenarios,
      };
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
    case "error": {
      if (message.code === "invalid_reply" && state.request?.submitted) {
        return { ...state, request: { ...state.request, submitted: false, error: message.text } };
      }
      const draftLost = DRAFT_SESSION_ERRORS[message.code];
      if (draftLost !== undefined) {
        const wasInDraft = state.draft !== null;
        return {
          ...state,
          draft: null,
          draftEntering: false,
          sessionLost: wasInDraft && state.seat === null ? draftLost : state.sessionLost,
        };
      }
      const lost = SESSION_ERRORS[message.code];
      if (lost !== undefined) {
        // Without a seat (e.g. a stale token after reloading the page) there is nothing to report.
        const wasInRoom = state.seat !== null || state.watching !== null;
        // A drafted match ends this way too: the draft itself stays.
        return {
          ...startPage(state),
          notices: state.notices,
          sessionLost: wasInRoom && state.draft === null ? lost : null,
          draft: state.draft,
        };
      }
      if (message.code === "start_failed" && state.room !== null) {
        // The room is over without a game; the page says so (StartFailed), so no notice. Whatever Forge had sent goes.
        return { ...state, ...NO_GAME, entering: false, deckResult: null };
      }
      return addNotice(
        // A refused replay (e.g. replay_running) goes back to the start page.
        { ...state, entering: false, draftEntering: false, replay: state.replay?.replay ? state.replay : null },
        {
          level: "error",
          source: "gateway",
          title: null,
          text: message.text,
          code: message.code,
        },
      );
    }
    case "pong":
      return state;
    case "puzzles":
      return { ...state, puzzles: message.puzzles };
    case "scenarios":
      return { ...state, scenarios: message.scenarios };
    case "joined":
    case "room":
    case "watching":
    case "deckResult":
      return onRoomMessage(state, message);
    case "state":
    case "prompt":
    case "buttons":
    case "selection":
    case "request":
    case "requestCancelled":
    case "notice":
    case "coinFlip":
    case "diceRoll":
    case "flipOntoBattlefield":
    case "tip":
    case "tipTaken":
    case "gameEvents":
    case "drawOffer":
    case "boardLimit":
    case "gameLog":
    case "gameOver":
      return onGameMessage(state, message);
    case "draftSets":
    case "draftJoined":
    case "draft":
    case "draftPack":
    case "draftPool":
    case "suggestedLands":
    case "suggestedDeck":
    case "draftLog":
    case "draftReplay":
      return onDraftMessage(state, message);
    case "cardSearch":
    case "cardLookup":
    case "deckFormats":
    case "deckCheck":
    case "deckLegality":
    case "deckFromLink":
    case "precons":
    case "preconDeck":
      return { ...state, deckEditor: onDeckEditorMessage(state.deckEditor, message) };
  }
}
