import type {
  DraftCard,
  DraftCube,
  DraftLog,
  DraftPhase,
  DraftReplay,
  DraftSeatState,
  DraftSet,
  DraftSetMode,
  DraftTheme,
  MatchResult,
  PodFormat,
  Standing,
  ServerMessage,
} from "@forge-table/protocol";
import type { NoticesPart } from "./notices.ts";
import type { RoomPart, SessionLost } from "./room.ts";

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

/** A draft replay (phase 015): the uploaded pick log, and Forge's replay of it once it has arrived. */
export interface ReplayState {
  readonly log: DraftLog;
  /** null = sent, waiting for draftReplay. */
  readonly replay: DraftReplay | null;
}

/** Gateway error codes that end this browser's draft seat. */
export const DRAFT_SESSION_ERRORS: Readonly<Record<string, SessionLost>> = {
  invalid_draft_token: "invalid",
  draft_replaced: "replaced",
  draft_closed: "closed",
};

/** The draft this tab sits in, and the replay it watches. */
export interface DraftPart {
  /** Sets a draft can use (answer to getDraftSets); null until asked. */
  readonly draftSets: DraftSources | null;
  /** The draft this tab sits in; null = none. */
  readonly draft: DraftState | null;
  /** createDraft/joinDraft sent, waiting for `draftJoined`. */
  readonly draftEntering: boolean;
  /** The draft replay being watched; null = none. */
  readonly replay: ReplayState | null;
}

export const NO_DRAFT: DraftPart = { draftSets: null, draft: null, draftEntering: false, replay: null };

/** The messages that change the draft. */
export type DraftMessage = Extract<
  ServerMessage,
  {
    type:
      | "draftSets"
      | "draftJoined"
      | "draft"
      | "draftPack"
      | "draftPool"
      | "suggestedLands"
      | "suggestedDeck"
      | "draftLog"
      | "draftReplay";
  }
>;

function updateDraft<S extends DraftPart>(state: S, change: (d: DraftState) => DraftState): S {
  return state.draft ? { ...state, draft: change(state.draft) } : state;
}

export function onDraftMessage<S extends DraftPart & NoticesPart & Pick<RoomPart, "sessionLost">>(
  state: S,
  message: DraftMessage,
): S {
  switch (message.type) {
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
  }
}
