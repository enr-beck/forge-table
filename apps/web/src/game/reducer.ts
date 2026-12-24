import type {
  BoardLimitKind,
  CardState,
  DraftCard,
  DraftCube,
  DraftLog,
  DraftPhase,
  DraftReplay,
  DraftSeatState,
  DraftSet,
  DraftSetMode,
  DraftTheme,
  EntityRef,
  GameMode,
  GameState,
  LegalFormats,
  LogEntry,
  MatchInfo,
  MatchResult,
  PodFormat,
  Precon,
  PuzzleInfo,
  ScenarioInfo,
  RequestPayload,
  Standing,
  RoomPhase,
  SeatState,
  ServerMessage,
  DropTargets,
  DrawVote,
} from "@forge-table/protocol";
import { PROTOCOL_VERSION } from "@forge-table/protocol";

/**
 * Client state = a pure function of the server messages received so far plus a few
 * local events. No rules here: everything shown comes from Forge via the gateway.
 */

export type ConnectionStatus = "connecting" | "open" | "closed";

export interface PromptState {
  readonly text: string;
  readonly cardId: number | null;
  /** Forge's plain priority prompt; its text only repeats what the table shows. */
  readonly priority: boolean;
  /** The card Forge shows with the prompt when it is not on the table (a card an explore revealed). */
  readonly shownCard: CardState | null;
  /** A "you may" question Forge can answer by itself from now on (action alwaysAnswer). */
  readonly canRemember: boolean;
}

export interface ButtonsState {
  readonly okLabel: string | null;
  readonly cancelLabel: string | null;
  readonly okEnabled: boolean;
  readonly cancelEnabled: boolean;
  readonly focusOk: boolean;
  /** OK pays the mana of something you are casting (Forge's Auto); see useAutoPay. */
  readonly autoPay: boolean;
  /** OK passes priority and Forge found nothing you could respond with; see useAutoPass. */
  readonly autoPass: boolean;
  /** OK ends your main phase and Forge found nothing left to play; see useAutoPass. */
  readonly autoEndMain: boolean;
  /** A yes/no question of Forge's: shown in the middle of the table (PromptBar). */
  readonly question: boolean;
  /** A step of the mulligan: shown with the hand large in the middle (MulliganHand). See the server message. */
  readonly mulligan: "keep" | "bottom" | null;
  /** Forge asks you to declare attackers; OK confirms those chosen so far. */
  readonly attack: boolean;
  /** Forge asks you to declare blockers; OK confirms those chosen so far. */
  readonly block: boolean;
}

/** What Forge's AI would play in your place (server message `tip`), shown until anything in the game changes. */
export type TipState = Omit<Extract<ServerMessage, { type: "tip" }>, "type">;

/**
 * What Forge's current prompt accepts and marks (server message `selection`), stored as sent.
 * The client only displays it; see game/marks.ts.
 */
export interface SelectionState {
  readonly cardIds: readonly number[];
  readonly min: number;
  readonly max: number;
  readonly targets: readonly EntityRef[];
  readonly chosen: readonly EntityRef[];
  readonly actionableIds: readonly number[];
  readonly autoTapIds: readonly number[];
  readonly shownCards: readonly CardState[];
  /** Possible targets of actionable hand cards for drag & drop (phase 047); a card without an entry takes any. */
  readonly dropTargets?: readonly DropTargets[];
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

export interface RoomInfo {
  readonly code: string;
  readonly phase: RoomPhase;
  readonly seats: readonly SeatState[];
  /** Constructed or Commander (phase 039), chosen by the room's creator. */
  readonly mode: GameMode;
  /** The Forge puzzle this room plays (phase 053), null for normal games. */
  readonly puzzle: PuzzleInfo | null;
  /** Names of the people watching (phase 051). */
  readonly spectators: readonly string[];
  /** The test scenario this room plays (phase 059), null for normal games and puzzles. */
  readonly scenario: ScenarioInfo | null;
}

export interface DeckCheck {
  readonly ok: boolean;
  readonly cardCount: number;
  readonly text: string | null;
}

/** Draft overview from the gateway's `draft` message (phase 010). */
export interface DraftInfo {
  readonly code: string;
  readonly phase: DraftPhase;
  readonly host: number;
  /** draft or sealed (phase 012). */
  readonly format: PodFormat;
  /** Games per match: 1 or 3. */
  readonly bestOf: number;
  readonly setCode: string;
  readonly setName: string;
  /** null = random, or secret for now (anybody could look up the packs with it). */
  readonly seed: string | null;
  readonly seats: readonly DraftSeatState[];
  readonly round: number;
  readonly pick: number;
  readonly rounds: number;
  readonly timerSeconds: number;
  readonly results: readonly MatchResult[];
  readonly standings: readonly Standing[];
  /** How the sets were chosen and the set of each pack round (phase 052). */
  readonly setMode: DraftSetMode;
  readonly sets: readonly DraftSet[];
  /** The cube instead of sets, null for sets. */
  readonly cube: DraftCube | null;
  /** The theme random sets are drawn from, null = all sets. */
  readonly theme: string | null;
}

/** What a draft can use (gateway's `draftSets`): sets, the gateway's default set, Forge's cubes and themes. */
export interface DraftSources {
  readonly sets: readonly DraftSet[];
  readonly defaultSet: string;
  readonly cubes: readonly DraftCube[];
  readonly themes: readonly DraftTheme[];
}

/** Your current pack. `receivedAt` (ms) lets the pick timer count down locally. */
export interface DraftPackState {
  readonly step: number;
  readonly round: number;
  readonly pick: number;
  readonly cards: readonly DraftCard[];
  readonly secondsLeft: number | null;
  /** Forge's pick tip (phase 060): pack indices, best first. */
  readonly topPicks: readonly number[];
  readonly receivedAt: number;
}

/** Everything about the draft this tab sits in; kept while a drafted match is played. */
export interface DraftState {
  /** Our draft seat after `draftJoined`. */
  readonly seat: number;
  readonly info: DraftInfo | null;
  readonly pack: DraftPackState | null;
  readonly pool: readonly DraftCard[];
  readonly log: DraftLog | null;
  /** Forge's last answer to suggestLands; a new object for every answer. */
  readonly suggestedLands: { readonly lands: readonly number[] } | null;
  /** Forge's last answer to suggestDeck; a new object for every answer. */
  readonly suggestedDeck: { readonly main: readonly number[]; readonly lands: readonly number[] } | null;
}

/** Why the seat is gone: token no longer valid, opened in another window, or room removed. */
export type SessionLost = "invalid" | "replaced" | "closed";

/** Gateway error codes that end this browser's seat. */
const SESSION_ERRORS: Readonly<Record<string, SessionLost>> = {
  invalid_token: "invalid",
  replaced: "replaced",
  room_closed: "closed",
};

/** Gateway error codes that end this browser's draft seat. */
const DRAFT_SESSION_ERRORS: Readonly<Record<string, SessionLost>> = {
  invalid_draft_token: "invalid",
  draft_replaced: "replaced",
  draft_closed: "closed",
};

/** A draft replay (phase 015): the uploaded pick log, and Forge's replay of it once it has arrived. */
export interface ReplayState {
  readonly log: DraftLog;
  /** null = sent, waiting for draftReplay. */
  readonly replay: DraftReplay | null;
}

/** A coin flip (server message coinFlip) with a number that goes up with every flip. */
export type CoinFlipState = Omit<Extract<ServerMessage, { type: "coinFlip" }>, "type"> & { readonly id: number };

/** Dice Forge rolled (server message diceRoll, phase 056), numbered like coin flips. */
export type DiceRollState = Omit<Extract<ServerMessage, { type: "diceRoll" }>, "type"> & { readonly id: number };

/** A card flipped onto the battlefield (server message flipOntoBattlefield, phase 056), numbered like coin flips. */
export type CardFlipState = Omit<Extract<ServerMessage, { type: "flipOntoBattlefield" }>, "type"> & {
  readonly id: number;
};

export interface ClientState {
  readonly connection: ConnectionStatus;
  /** Version the gateway announced in `welcome`, null before. */
  readonly serverProtocolVersion: number | null;
  /** The test scenario the gateway offers (phase 059, `welcome`), null on a normal gateway. */
  readonly serverScenario: ScenarioInfo | null;
  /** The gateway offers a list of test scenarios (phase 066, `welcome`); never when hosting. */
  readonly scenariosOffered: boolean;
  /** That list as last sent; null = not asked yet. */
  readonly scenarios: readonly ScenarioInfo[] | null;
  /** createRoom/joinRoom sent, waiting for `joined` (or an error). */
  readonly entering: boolean;
  /** Watching a room without a seat (phase 051), after `watching`; null = not watching. */
  readonly watching: { readonly roomCode: string; readonly name: string } | null;
  /** Our seat in the room after `joined`; null = not in a room. */
  readonly seat: number | null;
  readonly room: RoomInfo | null;
  /** Answer to the last `setDeck`. */
  readonly deckResult: DeckCheck | null;
  readonly game: GameState | null;
  readonly prompt: PromptState | null;
  readonly buttons: ButtonsState | null;
  readonly selection: SelectionState | null;
  readonly tip: TipState | null;
  /**
   * A tip can be asked for now (action askTip). Not part of `buttons`: those stay as they are after a click until
   * Forge asks again, and auto-pass acts on every new `buttons` object.
   */
  readonly canTip: boolean;
  /**
   * The last coin flip Forge showed (server message coinFlip); id goes up with every flip, so the table shows
   * each one once.
   */
  readonly coinFlip: CoinFlipState | null;
  /** The last dice Forge rolled (phase 056), shown once like the coin. */
  readonly diceRoll: DiceRollState | null;
  /** The last card Forge flipped onto the battlefield (phase 056), shown once like the coin. */
  readonly cardFlip: CardFlipState | null;
  /** Forge's game log of the current game, filtered for you by the gateway (server message gameLog), oldest first. */
  readonly gameLog: readonly LogEntry[];
  readonly request: OpenRequest | null;
  readonly notices: readonly Notice[];
  readonly nextNoticeId: number;
  /**
   * Set by `gameOver`; `winner` null = draw / unknown, `match` = score of a match of several games.
   * Cleared when the next game of the match starts. `nextGameSent`: this player is ready for it.
   */
  readonly gameOver: {
    readonly winner: string | null;
    readonly match: MatchInfo | null;
    readonly nextGameSent: boolean;
  } | null;
  /**
   * The last draw offer of the current game (server message drawOffer, phase 048). Cleared with the game over and
   * when a new game starts; a declined one stays until then, so the offerer's button stays as it is.
   */
  readonly drawOffer: DrawOfferState | null;
  /** The game ended in a draw because this board got too large for the gateway; null = it did not. */
  readonly boardLimit: BoardSize | null;
  /** The seat could not be kept (see SessionLost); shown as a dialog until reset. */
  readonly sessionLost: SessionLost | null;
  /** Sets a draft can use (answer to getDraftSets); null until asked. */
  readonly draftSets: DraftSources | null;
  /** Forge's puzzles (answer to getPuzzles, phase 053); null until asked. */
  readonly puzzles: readonly PuzzleInfo[] | null;
  /** The draft this tab sits in; null = none. */
  readonly draft: DraftState | null;
  /** createDraft/joinDraft sent, waiting for `draftJoined`. */
  readonly draftEntering: boolean;
  /** The draft replay being watched; null = none. */
  readonly replay: ReplayState | null;
  /** Forge's answers for the deck editor (phase 016); kept when going back to the start page. */
  readonly deckEditor: DeckEditorState;
}

/** A draw offer as the gateway sent it last (server message drawOffer). */
export interface DrawOfferState {
  readonly offererId: number;
  readonly votes: readonly DrawVote[];
  readonly result: "accepted" | "declined" | null;
}

/** Whether you still have to answer this draw offer. */
export function drawOfferToAnswer(offer: DrawOfferState | null, youId: number | null): boolean {
  return (
    offer !== null && offer.result === null && offer.votes.some((v) => v.playerId === youId && v.vote === "pending")
  );
}

/** What Forge says about one saved deck (answer to checkDeckFormats): legal formats, colours, analysis and bracket. */
export type DeckFacts = Omit<LegalFormats, "id">;

/** Last answers to getDeckFormats, searchCards, checkDeck, checkDeckFormats and lookupCards. */
export interface DeckEditorState {
  readonly formats: readonly string[] | null;
  readonly search: Omit<Extract<ServerMessage, { type: "cardSearch" }>, "type"> | null;
  readonly check: Omit<Extract<ServerMessage, { type: "deckCheck" }>, "type"> | null;
  /** Every card seen in a search so far, by lower-case name: mana cost and preview for deck rows. */
  readonly known: Readonly<Record<string, DraftCard>>;
  /** Names Forge does not know (answer to lookupCards, phase 041), lower-case. */
  readonly unknown: Readonly<Record<string, true>>;
  /** Formats each saved deck is legal in and its colours, by legalityKey (deck id + text fingerprint); kept until reload. */
  readonly legality: Readonly<Record<string, DeckFacts>>;
  /** Forge's preconstructed decks (answer to getPrecons, phase 033); null until asked. */
  readonly precons: readonly Precon[] | null;
  /** Text lists of precons fetched so far (getPreconDeck), by precon id; null = the gateway does not know it. */
  readonly preconTexts: Readonly<Record<string, string | null>>;
  /** Last answer to loadDeckLink (phase 075). */
  readonly link: Omit<Extract<ServerMessage, { type: "deckFromLink" }>, "type"> | null;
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

/** At most this many notices are kept; older ones drop out. */
export const MAX_NOTICES = 5;

export const initialState: ClientState = {
  connection: "connecting",
  serverProtocolVersion: null,
  entering: false,
  watching: null,
  seat: null,
  room: null,
  deckResult: null,
  game: null,
  prompt: null,
  buttons: null,
  selection: null,
  tip: null,
  canTip: false,
  coinFlip: null,
  diceRoll: null,
  cardFlip: null,
  gameLog: [],
  request: null,
  notices: [],
  nextNoticeId: 1,
  gameOver: null,
  drawOffer: null,
  boardLimit: null,
  sessionLost: null,
  draftSets: null,
  puzzles: null,
  serverScenario: null,
  scenariosOffered: false,
  scenarios: null,
  draft: null,
  draftEntering: false,
  replay: null,
  deckEditor: {
    formats: null,
    search: null,
    check: null,
    known: {},
    unknown: {},
    legality: {},
    precons: null,
    preconTexts: {},
    link: null,
  },
};

/** The parts of the state that belong to a room and its game (cleared when a drafted match is left). */
const NO_ROOM = {
  entering: false,
  watching: null,
  seat: null,
  room: null,
  deckResult: null,
  game: null,
  prompt: null,
  buttons: null,
  selection: null,
  tip: null,
  canTip: false,
  coinFlip: null,
  diceRoll: null,
  cardFlip: null,
  gameLog: [],
  request: null,
  gameOver: null,
  drawOffer: null,
  boardLimit: null,
} as const;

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
      return {
        ...initialState,
        connection: state.connection,
        nextNoticeId: state.nextNoticeId,
        draftSets: state.draftSets,
        puzzles: state.puzzles,
        serverScenario: state.serverScenario,
        scenariosOffered: state.scenariosOffered,
        scenarios: state.scenarios,
        deckEditor: state.deckEditor,
      };
    case "draftEntering":
      return { ...state, draftEntering: true, sessionLost: null };
    case "leaveMatch":
      return { ...state, ...NO_ROOM, deckResult: null };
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

function updateDraft(state: ClientState, change: (d: DraftState) => DraftState): ClientState {
  return state.draft ? { ...state, draft: change(state.draft) } : state;
}

/** Messages after which a tip may be out of date. */
const ENDS_TIP: ReadonlySet<ServerMessage["type"]> = new Set([
  "state",
  "prompt",
  "buttons",
  "selection",
  "request",
  "gameOver",
]);

function onServerMessage(before: ClientState, message: ServerMessage): ClientState {
  const state = before.tip !== null && ENDS_TIP.has(message.type) ? { ...before, tip: null } : before;
  switch (message.type) {
    case "welcome": {
      const next = {
        ...state,
        serverProtocolVersion: message.protocolVersion,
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
    case "state":
      // A running game after a game over: the next game of the match has started.
      return {
        ...state,
        game: message.state,
        gameOver: message.state.gameOver ? state.gameOver : null,
        // A new game of the match has started: an offer from the last one is over.
        drawOffer: state.gameOver !== null && !message.state.gameOver ? null : state.drawOffer,
        boardLimit: state.gameOver !== null && !message.state.gameOver ? null : state.boardLimit,
      };
    case "prompt":
      return {
        ...state,
        prompt: {
          text: message.text,
          cardId: message.cardId,
          priority: message.priority,
          shownCard: message.shownCard,
          canRemember: message.canRemember,
        },
      };
    case "buttons":
      return {
        ...state,
        buttons: {
          okLabel: message.okLabel,
          cancelLabel: message.cancelLabel,
          okEnabled: message.okEnabled,
          cancelEnabled: message.cancelEnabled,
          focusOk: message.focusOk,
          autoPay: message.autoPay,
          autoPass: message.autoPass,
          autoEndMain: message.autoEndMain,
          question: message.question,
          mulligan: message.mulligan,
          attack: message.attack,
          block: message.block,
        },
        canTip: message.tip,
      };
    case "selection":
      return {
        ...state,
        selection: {
          cardIds: message.cardIds,
          min: message.min,
          max: message.max,
          targets: message.targets,
          chosen: message.chosen,
          actionableIds: message.actionableIds,
          autoTapIds: message.autoTapIds,
          shownCards: message.shownCards,
          dropTargets: message.dropTargets,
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
    case "coinFlip":
      return {
        ...state,
        coinFlip: {
          id: (state.coinFlip?.id ?? 0) + 1,
          playerId: message.playerId,
          heads: message.heads,
          startingToss: message.startingToss,
        },
      };
    case "diceRoll":
      return { ...state, diceRoll: { id: (state.diceRoll?.id ?? 0) + 1, dice: message.dice } };
    case "flipOntoBattlefield":
      return {
        ...state,
        cardFlip: {
          id: (state.cardFlip?.id ?? 0) + 1,
          cardId: message.cardId,
          cardName: message.cardName,
          timesFlipped: message.timesFlipped,
          hitNames: message.hitNames,
        },
      };
    case "tip":
      return {
        ...state,
        tip: { kind: message.kind, cardId: message.cardId, cardName: message.cardName, ability: message.ability },
      };
    case "tipTaken":
      return addNotice(state, {
        level: "info",
        source: "client",
        title: null,
        text: message.playerName,
        code: "tip_taken",
      });
    case "gameEvents":
      return state; // sounds only (App, game/sounds.ts)
    case "drawOffer": {
      const next = {
        ...state,
        drawOffer: { offererId: message.offererId, votes: message.votes, result: message.result },
      };
      // Your own offer was turned down: say so once (an accepted one ends the game, gameOver tells).
      if (message.result === "declined" && message.offererId === state.game?.youId) {
        return addNotice(next, { level: "info", source: "client", title: null, text: "", code: "draw_declined" });
      }
      return next;
    }
    case "boardLimit": {
      const board = { kind: message.kind, playerName: message.playerName, count: message.count, limit: message.limit };
      if (message.reached) return { ...state, boardLimit: board };
      return addNotice(state, {
        level: "warning",
        source: "client",
        title: null,
        text: "",
        code: "board_large",
        board,
      });
    }
    case "gameLog":
      return { ...state, gameLog: message.reset ? message.entries : [...state.gameLog, ...message.entries] };
    case "gameOver":
      return {
        ...state,
        gameOver: { winner: message.winner, match: message.match, nextGameSent: false },
        drawOffer: null,
        coinFlip: null,
        diceRoll: null,
        cardFlip: null,
        request: null,
        prompt: null,
        buttons: null,
        selection: null,
      };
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
          ...initialState,
          connection: state.connection,
          serverProtocolVersion: state.serverProtocolVersion,
          serverScenario: state.serverScenario,
          scenariosOffered: state.scenariosOffered,
          scenarios: state.scenarios,
          notices: state.notices,
          nextNoticeId: state.nextNoticeId,
          sessionLost: wasInRoom && state.draft === null ? lost : null,
          draftSets: state.draftSets,
          deckEditor: state.deckEditor,
          draft: state.draft,
        };
      }
      if (message.code === "start_failed" && state.room !== null) {
        // The room is over without a game; the page says so (StartFailed), so no notice. Whatever Forge had sent goes.
        return { ...state, ...NO_ROOM, seat: state.seat, room: state.room, watching: state.watching };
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
    case "joined":
      return { ...state, entering: false, seat: message.seat, sessionLost: null };
    case "room":
      return {
        ...state,
        room: {
          code: message.code,
          phase: message.phase,
          seats: message.seats,
          mode: message.mode,
          puzzle: message.puzzle,
          spectators: message.spectators,
          scenario: message.scenario ?? null,
        },
      };
    case "watching":
      return {
        ...state,
        entering: false,
        watching: { roomCode: message.roomCode, name: message.name },
        sessionLost: null,
      };
    case "puzzles":
      return { ...state, puzzles: message.puzzles };
    case "scenarios":
      return { ...state, scenarios: message.scenarios };
    case "deckResult":
      return { ...state, deckResult: { ok: message.ok, cardCount: message.cardCount, text: message.text } };
    case "draftSets":
      return {
        ...state,
        draftSets: {
          sets: message.sets,
          defaultSet: message.defaultSet,
          cubes: message.cubes,
          themes: message.themes,
        },
      };
    case "draftJoined":
      return {
        ...state,
        draftEntering: false,
        sessionLost: null,
        draft:
          state.draft?.seat === message.seat && state.draft.info?.code === message.code
            ? state.draft
            : {
                seat: message.seat,
                info: null,
                pack: null,
                pool: [],
                log: null,
                suggestedLands: null,
                suggestedDeck: null,
              },
      };
    case "draft": {
      const { type: _type, ...info } = message;
      // The gateway accepted a cube: what was wrong with the list before no longer matters.
      const notices = info.cube ? state.notices.filter((n) => n.code !== "bad_cube") : state.notices;
      return updateDraft({ ...state, notices }, (d) => ({ ...d, info }));
    }
    case "draftPack": {
      const { type: _type, ...pack } = message;
      return updateDraft(state, (d) => ({ ...d, pack: { ...pack, receivedAt: Date.now() } }));
    }
    case "draftPool":
      return updateDraft(state, (d) => ({ ...d, pool: message.cards }));
    case "suggestedLands":
      return updateDraft(state, (d) => ({ ...d, suggestedLands: { lands: message.lands } }));
    case "suggestedDeck":
      return updateDraft(state, (d) => ({ ...d, suggestedDeck: { main: message.main, lands: message.lands } }));
    case "draftLog":
      return updateDraft(state, (d) => ({ ...d, log: message.log }));
    case "draftReplay":
      // Only the answer to our own request; a late one after closing is dropped.
      return state.replay ? { ...state, replay: { ...state.replay, replay: message.replay } } : state;
    case "cardSearch": {
      const { type: _type, ...answer } = message;
      const known = { ...state.deckEditor.known };
      for (const card of message.cards) known[card.name.toLowerCase()] = card;
      // The next cards of the same search (protocol 64) go after those already shown; a first part replaces them.
      // Next cards that do not fit (another search by now, or sent twice) are dropped.
      const before = state.deckEditor.search;
      let search = answer.offset === 0 ? answer : before;
      if (answer.offset > 0 && before?.searchId === answer.searchId && before.cards.length === answer.offset) {
        search = { ...answer, offset: 0, cards: [...before.cards, ...answer.cards] };
      }
      return { ...state, deckEditor: { ...state.deckEditor, search, known } };
    }
    case "cardLookup": {
      const known = { ...state.deckEditor.known };
      const unknown = { ...state.deckEditor.unknown };
      for (const { name, card } of message.cards) {
        if (card === null) {
          unknown[name.toLowerCase()] = true;
        } else {
          known[name.toLowerCase()] = card;
          known[card.name.toLowerCase()] = card;
        }
      }
      return { ...state, deckEditor: { ...state.deckEditor, known, unknown } };
    }
    case "deckFormats":
      return { ...state, deckEditor: { ...state.deckEditor, formats: message.formats } };
    case "deckCheck": {
      const { type: _type, ...check } = message;
      return { ...state, deckEditor: { ...state.deckEditor, check } };
    }
    case "deckLegality": {
      const legality = { ...state.deckEditor.legality };
      for (const { id, ...facts } of message.decks) legality[id] = facts;
      return { ...state, deckEditor: { ...state.deckEditor, legality } };
    }
    case "deckFromLink": {
      const { type: _type, ...link } = message;
      return { ...state, deckEditor: { ...state.deckEditor, link } };
    }
    case "precons":
      return { ...state, deckEditor: { ...state.deckEditor, precons: message.decks } };
    case "preconDeck": {
      const preconTexts = { ...state.deckEditor.preconTexts, [message.id]: message.deck };
      return { ...state, deckEditor: { ...state.deckEditor, preconTexts } };
    }
  }
}

/** Seats of other humans whose browser is currently disconnected (during a game). */
export function disconnectedOpponents(state: ClientState): readonly SeatState[] {
  if (state.room?.phase !== "playing") return [];
  return state.room.seats.filter((s) => s.seat !== state.seat && s.kind === "human" && s.name !== null && !s.connected);
}

function addNotice(state: ClientState, notice: Omit<Notice, "id">): ClientState {
  const notices = [...state.notices, { ...notice, id: state.nextNoticeId }].slice(-MAX_NOTICES);
  return { ...state, notices, nextNoticeId: state.nextNoticeId + 1 };
}
