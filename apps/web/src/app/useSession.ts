import { useCallback, useReducer, useRef, useState } from "react";
import type { ClientAction, ClientMessage, DraftLog, GameEventEntry, ServerMessage } from "@forge-table/protocol";
import { config } from "../config.ts";
import { deckKeyOf } from "../decks/deckStats.ts";
import type { SavedDeck } from "../decks/deckStore.ts";
import { storedDeck } from "../decks/storedDeck.ts";
import { PLAYED_DECK_KEY } from "../decks/useRecordGame.ts";
import { DRAFT_SESSION_ERRORS, initialState, reducer, SESSION_ERRORS, type ConnectionStatus } from "../game/reducer.ts";
import { storedPlayerName, type StartRequest } from "../game/startChoices.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { afterIntro } from "../net/intro.ts";
import { DRAFT_TOKEN_KEY, readStored, TOKEN_KEY, WATCH_KEY, writeStored } from "../net/storage.ts";
import { useGateway, type Gateway, type SocketFactory } from "../net/useGateway.ts";

/** Actions that answer Forge's prompt. */
const ANSWERS_PROMPT: ReadonlySet<ClientAction["kind"]> = new Set(["ok", "cancel", "passUntilEndOfTurn"]);

/** Gateway errors after which a watched room is not watched again. */
const WATCH_ERROR_CODES: ReadonlySet<string> = new Set(["room_not_found", "too_many_spectators", "room_closed"]);

/** The room this tab watches, from session storage (phase 051); null when none or unreadable. */
function readWatched(): { code: string; name: string } | null {
  try {
    const v: unknown = JSON.parse(readStored("session", WATCH_KEY) ?? "null");
    if (typeof v === "object" && v !== null && "code" in v && "name" in v) {
      const { code, name } = v;
      if (typeof code === "string" && typeof name === "string") return { code, name };
    }
  } catch {
    // not JSON: nothing to watch
  }
  return null;
}

/** Remembers the tokens of our seats, and forgets those that are useless after an error. */
function storeSeats(message: ServerMessage): void {
  if (message.type === "joined") writeStored("session", TOKEN_KEY, message.token);
  if (message.type === "draftJoined") writeStored("session", DRAFT_TOKEN_KEY, message.token);
  if (message.type !== "error") return;
  if (SESSION_ERRORS[message.code] !== undefined) writeStored("session", TOKEN_KEY, null);
  if (DRAFT_SESSION_ERRORS[message.code] !== undefined) writeStored("session", DRAFT_TOKEN_KEY, null);
  // A room that cannot be watched (any more): no new try after the next reconnect.
  if (WATCH_ERROR_CODES.has(message.code)) writeStored("session", WATCH_KEY, null);
}

/**
 * This tab's session with the gateway: the client state, how the tab gets a seat (or watches) and gives it up, and
 * how it takes the seat back after a reload or a dropped connection.
 */
export function useSession({
  decks,
  onGameEvents,
  createSocket,
}: {
  decks: readonly SavedDeck[];
  /** Forge's game events, with our player id; they change nothing in the state. */
  onGameEvents: (events: readonly GameEventEntry[], youId: number | null) => void;
  createSocket?: SocketFactory;
}) {
  const t = useT();
  const [state, dispatch] = useReducer(reducer, initialState);
  // The start page's choice, kept until the seat is ours and the deck has been sent.
  const pending = useRef<StartRequest | null>(null);
  // dev.sh --scenario (phase 059): the gateway names its test scenario in `welcome`, and the first one of this page
  // starts it at once, unless a seat, draft or watched room is resumed. Later ones (reconnects) do not.
  const scenarioOffered = useRef(false);
  // The connection opened while the intro was playing; the seat is taken back when it ends.
  const resumeWaits = useRef(false);
  const [lobbyDeck, setLobbyDeck] = useState(storedDeck);

  const startOfferedScenario = (send: Gateway["send"]) => {
    if (scenarioOffered.current) return;
    scenarioOffered.current = true;
    const resuming =
      readStored("session", TOKEN_KEY) !== null ||
      readStored("session", DRAFT_TOKEN_KEY) !== null ||
      readWatched() !== null;
    const playerName = storedPlayerName() ?? t("scenario.defaultName");
    if (!resuming && send({ type: "startScenario", playerName, scenario: null })) dispatch({ type: "entering" });
  };

  /** The way into a room: seat, then deck, then (against the AI) ready. */
  const continueEntering = (message: ServerMessage, send: Gateway["send"]) => {
    const request = pending.current;
    if (!request) return;
    if (message.type === "joined") {
      send({ type: "setDeck", deck: request.deck });
    } else if (message.type === "deckResult") {
      if (message.ok && request.autoReady) send({ type: "setReady", ready: true });
      pending.current = null;
    } else if (message.type === "error") {
      pending.current = null; // e.g. room_not_found: back to the start page
    }
  };

  const onMessage = (message: ServerMessage, send: Gateway["send"]) => {
    storeSeats(message);
    dispatch({ type: "server", message });
    if (message.type === "welcome" && message.scenario) afterIntro(() => startOfferedScenario(send));
    if (message.type === "gameEvents") onGameEvents(message.events, state.game?.youId ?? null);
    continueEntering(message, send);
  };

  /** After a reload or a dropped connection: takes our seat back. */
  const resumeSeats = (send: Gateway["send"]) => {
    const draftToken = readStored("session", DRAFT_TOKEN_KEY);
    if (draftToken && send({ type: "resumeDraft", token: draftToken })) dispatch({ type: "draftEntering" });
    const token = readStored("session", TOKEN_KEY);
    if (token && send({ type: "resume", token })) dispatch({ type: "entering" });
    // Spectators (phase 051) have no token: they watch the same room again.
    const watched = readWatched();
    if (watched && send({ type: "watchRoom", code: watched.code, playerName: watched.name })) {
      dispatch({ type: "entering" });
    }
  };

  const onStatus = (status: ConnectionStatus, send: Gateway["send"]) => {
    dispatch({ type: "connection", status });
    // A second connection during the intro must not take the seat back twice.
    if (status !== "open" || resumeWaits.current) return;
    resumeWaits.current = true;
    afterIntro(() => {
      resumeWaits.current = false;
      resumeSeats(send);
    });
  };

  const gateway = useGateway({
    url: config.gatewayUrl,
    pingIntervalMs: config.pingIntervalMs,
    onMessage,
    onStatus,
    ...(createSocket ? { createSocket } : {}),
  });

  const send = useCallback(
    (message: ClientMessage) => {
      if (!gateway.send(message)) return;
      if (message.type === "reply") dispatch({ type: "replySent", requestId: message.requestId });
      if (message.type === "createDraft" || message.type === "joinDraft") dispatch({ type: "draftEntering" });
    },
    [gateway],
  );
  const act = (action: ClientAction) => {
    send({ type: "action", action });
    if (ANSWERS_PROMPT.has(action.kind)) dispatch({ type: "promptAnswered" });
  };
  const sendDeck = (deck: string) => {
    writeStored("session", PLAYED_DECK_KEY, deckKeyOf(deck, decks));
    send({ type: "setDeck", deck });
  };

  /** Opens or joins a room; the deck follows once the seat is ours. */
  const enter = (request: StartRequest) => {
    pending.current = request;
    writeStored("session", PLAYED_DECK_KEY, deckKeyOf(request.deck, decks));
    setLobbyDeck(request.deck);
    if (gateway.send(request.message)) dispatch({ type: "entering" });
    else pending.current = null;
  };
  /**
   * Starts one of Forge's puzzles (phase 053) or a test scenario (null = the one of dev.sh --scenario): the gateway
   * seats us and starts the game, no deck to send.
   */
  const enterPrepared = (message: Extract<ClientMessage, { type: "startPuzzle" | "startScenario" }>) => {
    pending.current = null;
    if (gateway.send(message)) dispatch({ type: "entering" });
  };
  const watch = (code: string, playerName: string) => {
    if (!gateway.send({ type: "watchRoom", code, playerName })) return;
    writeStored("session", WATCH_KEY, JSON.stringify({ code, name: playerName }));
    dispatch({ type: "entering" });
  };
  /**
   * Leaves the room (concedes a running game on the gateway) and goes back to the start page –
   * or, for a drafted match, back to the draft, which stays.
   */
  const leaveRoom = () => {
    if (state.seat !== null || state.watching !== null) gateway.send({ type: "leaveRoom" });
    writeStored("session", TOKEN_KEY, null);
    writeStored("session", WATCH_KEY, null);
    writeStored("session", PLAYED_DECK_KEY, null);
    pending.current = null;
    if (state.draft !== null && state.sessionLost === null) dispatch({ type: "leaveMatch" });
    else {
      writeStored("session", DRAFT_TOKEN_KEY, null);
      dispatch({ type: "reset" });
    }
  };
  const leaveDraft = () => {
    gateway.send({ type: "leaveDraft" });
    writeStored("session", DRAFT_TOKEN_KEY, null);
    dispatch({ type: "leaveDraft" });
  };
  const nextGame = () => {
    act({ kind: "nextGame" });
    dispatch({ type: "nextGameSent" });
  };
  const openReplay = (log: DraftLog) => {
    if (gateway.send({ type: "replayDraft", log })) dispatch({ type: "replayRequested", log });
  };
  const closeReplay = () => dispatch({ type: "closeReplay" });
  const dismissNotice = (id: number) => dispatch({ type: "dismissNotice", id });

  return {
    state,
    connected: state.connection === "open",
    gateway,
    /** The deck chosen on the start page, for the lobby. */
    lobbyDeck,
    send,
    act,
    sendDeck,
    enter,
    enterPrepared,
    watch,
    leaveRoom,
    leaveDraft,
    nextGame,
    openReplay,
    closeReplay,
    dismissNotice,
  };
}

export type Session = ReturnType<typeof useSession>;
