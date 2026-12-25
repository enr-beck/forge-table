import type { GameMode, PuzzleInfo, ScenarioInfo, RoomPhase, SeatState, ServerMessage } from "@forge-table/protocol";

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

/** Why the seat is gone: token no longer valid, opened in another window, or room removed. */
export type SessionLost = "invalid" | "replaced" | "closed";

/** Gateway error codes that end this browser's seat. */
export const SESSION_ERRORS: Readonly<Record<string, SessionLost>> = {
  invalid_token: "invalid",
  replaced: "replaced",
  room_closed: "closed",
};

/** The room this tab sits in or watches. */
export interface RoomPart {
  /** createRoom/joinRoom sent, waiting for `joined` (or an error). */
  readonly entering: boolean;
  /** Watching a room without a seat (phase 051), after `watching`; null = not watching. */
  readonly watching: { readonly roomCode: string; readonly name: string } | null;
  /** Our seat in the room after `joined`; null = not in a room. */
  readonly seat: number | null;
  readonly room: RoomInfo | null;
  /** Answer to the last `setDeck`. */
  readonly deckResult: DeckCheck | null;
  /** The seat could not be kept (see SessionLost); shown as a dialog until reset. */
  readonly sessionLost: SessionLost | null;
}

export const NO_ROOM: RoomPart = {
  entering: false,
  watching: null,
  seat: null,
  room: null,
  deckResult: null,
  sessionLost: null,
};

/** Seats of other humans whose browser is currently disconnected (during a game). */
export function disconnectedOpponents(state: RoomPart): readonly SeatState[] {
  if (state.room?.phase !== "playing") return [];
  return state.room.seats.filter((s) => s.seat !== state.seat && s.kind === "human" && s.name !== null && !s.connected);
}

/** The messages that change the room. */
export type RoomMessage = Extract<ServerMessage, { type: "joined" | "room" | "watching" | "deckResult" }>;

export function onRoomMessage<S extends RoomPart>(state: S, message: RoomMessage): S {
  switch (message.type) {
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
    case "deckResult":
      return { ...state, deckResult: { ok: message.ok, cardCount: message.cardCount, text: message.text } };
  }
}
