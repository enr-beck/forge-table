/**
 * Wire protocol between the gateway (Java) and browser clients.
 * Java counterpart: package forgetable.gateway.protocol. Keep both in sync;
 * ProtocolContractTest (Java) and fixtures.test.ts check it.
 *
 * Conventions: every field is present; "no value" is `null` (never omitted).
 */

// ---------------------------------------------------------------- shared

/** Reference to a card, player or stack item by Forge's trackable id. */
export interface EntityRef {
  readonly kind: "card" | "player" | "stack";
  readonly id: number;
}

export const ZONES = ["battlefield", "hand", "graveyard", "exile", "command", "library", "stack", "other"] as const;
export type Zone = (typeof ZONES)[number];

/** Forge's turn steps (PhaseType names), in turn order. GameState.phase is one of these. */
export const PHASES = [
  "UNTAP",
  "UPKEEP",
  "DRAW",
  "MAIN1",
  "COMBAT_BEGIN",
  "COMBAT_DECLARE_ATTACKERS",
  "COMBAT_DECLARE_BLOCKERS",
  "COMBAT_FIRST_STRIKE_DAMAGE",
  "COMBAT_DAMAGE",
  "COMBAT_END",
  "MAIN2",
  "END_OF_TURN",
  "CLEANUP",
] as const;
export type Phase = (typeof PHASES)[number];

export const MANA_COLORS = ["W", "U", "B", "R", "G", "C"] as const;
export type ManaColor = (typeof MANA_COLORS)[number];

// ---------------------------------------------------------------- game state

/**
 * One card as this player may see it. If `hidden` is true, only id, zone, owner,
 * controller, tapped and faceDown are filled; all other fields are null.
 */
export interface CardState {
  readonly id: number;
  readonly hidden: boolean;
  readonly zone: Zone;
  readonly ownerId: number | null;
  readonly controllerId: number | null;
  readonly name: string | null;
  readonly manaCost: string | null;
  readonly typeLine: string | null;
  readonly text: string | null;
  readonly power: number | null;
  readonly toughness: number | null;
  readonly loyalty: string | null;
  readonly setCode: string | null;
  /**
   * Opaque id of this card face's image, served by the gateway at /img/<imageKey> (phase 009).
   * Null when the card is hidden or face down, when the gateway has no image for it, or when
   * images are switched off (FT_IMAGES_ENABLED=false): the client then shows text or the card back.
   */
  readonly imageKey: string | null;
  readonly tapped: boolean;
  readonly faceDown: boolean;
  readonly sick: boolean;
  readonly token: boolean;
  readonly damage: number;
  readonly attachedToId: number | null;
  readonly counters: Readonly<Record<string, number>>;
}

export interface PlayerState {
  readonly id: number;
  readonly name: string;
  readonly life: number;
  readonly poison: number;
  readonly handSize: number;
  readonly librarySize: number;
  /** Own hand: all cards. Others: only cards Forge lets this player see. */
  readonly hand: readonly CardState[];
  readonly battlefield: readonly CardState[];
  readonly graveyard: readonly CardState[];
  readonly exile: readonly CardState[];
  readonly command: readonly CardState[];
  readonly manaPool: Readonly<Record<ManaColor, number>>;
}

export interface StackItemState {
  readonly id: number;
  readonly text: string;
  readonly sourceCardId: number | null;
  /** Image of the source card, same rules as CardState.imageKey (null if hidden or face down). */
  readonly imageKey: string | null;
  readonly controllerId: number | null;
  /** Cards, players and stack items this spell or ability targets (Forge's StackItemView). */
  readonly targets: readonly EntityRef[];
}

/** One attacking creature, from Forge's CombatView. */
export interface AttackerState {
  readonly attackerId: number;
  /** The player, planeswalker or battle it attacks; null if Forge reports none. */
  readonly defender: EntityRef | null;
  /** Creatures blocking it (empty = unblocked or not yet declared). */
  readonly blockerIds: readonly number[];
}

export interface CombatState {
  readonly attackers: readonly AttackerState[];
}

export interface GameState {
  readonly youId: number | null;
  readonly turn: number;
  /** Forge's PhaseType name, e.g. "MAIN1", "COMBAT_DECLARE_ATTACKERS". */
  readonly phase: string | null;
  readonly activePlayerId: number | null;
  readonly players: readonly PlayerState[];
  readonly stack: readonly StackItemState[];
  /** Current combat; null outside combat. */
  readonly combat: CombatState | null;
  readonly gameOver: boolean;
}

// ---------------------------------------------------------------- requests (server asks, client replies)

export interface ChoiceOption {
  /** Display text; null for a card this player may not see. */
  readonly label: string | null;
  readonly ref: EntityRef | null;
}

/** Yes/no question. Reply: `{ kind: "confirm" }`. */
export interface ConfirmRequest {
  readonly kind: "confirm";
  readonly title: string | null;
  readonly text: string;
  readonly cardIds: readonly number[];
  readonly yesLabel: string | null;
  readonly noLabel: string | null;
  readonly defaultYes: boolean;
}

/** Pick between `min` and `max` options. Reply: `{ kind: "indices" }`. */
export interface ChooseRequest {
  readonly kind: "choose";
  readonly title: string | null;
  readonly text: string;
  readonly min: number;
  readonly max: number;
  readonly options: readonly ChoiceOption[];
  /**
   * The card this choice is about, when Forge asks which of its abilities to play (MDFC side, adventure,
   * cycling, …); the client may show the options next to that card. Null for every other choice and
   * whenever the player may not see the card.
   */
  readonly sourceId: number | null;
}

/** Free text or number. Reply: `{ kind: "text" }` (null = cancel). */
export interface InputRequest {
  readonly kind: "input";
  readonly title: string | null;
  readonly text: string;
  readonly initial: string | null;
  readonly numeric: boolean;
  readonly suggestions: readonly string[];
}

/** Put items in order (first = top). Reply: `{ kind: "indices" }` with the chosen order. */
export interface OrderRequest {
  readonly kind: "order";
  readonly title: string | null;
  readonly text: string;
  readonly min: number;
  readonly max: number;
  readonly items: readonly ChoiceOption[];
}

/** Split `total` among targets (e.g. combat damage). Reply: `{ kind: "amounts" }`, one number per target. */
export interface DistributeRequest {
  readonly kind: "distribute";
  readonly title: string | null;
  readonly text: string;
  readonly sourceId: number | null;
  readonly total: number;
  readonly maySkip: boolean;
  readonly targets: readonly ChoiceOption[];
}

export type RequestPayload = ConfirmRequest | ChooseRequest | InputRequest | OrderRequest | DistributeRequest;
export const REQUEST_KINDS = ["confirm", "choose", "input", "order", "distribute"] as const;

export type ReplyValue =
  | { readonly kind: "confirm"; readonly yes: boolean }
  | { readonly kind: "indices"; readonly indices: readonly number[] }
  | { readonly kind: "text"; readonly text: string | null }
  /** `amounts: null` = skip (only if the request allows it). */
  | { readonly kind: "amounts"; readonly amounts: readonly number[] | null };
export const REPLY_KINDS = ["confirm", "indices", "text", "amounts"] as const;

// ---------------------------------------------------------------- rooms

/** Who sits on a seat: a browser player or the Forge AI. */
export type SeatKind = "human" | "ai";

/** lobby = waiting for decks/ready, playing = Forge runs the game, finished = game over. */
export type RoomPhase = "lobby" | "playing" | "finished";

export interface SeatState {
  /** 0 = room creator, 1 = second player. */
  readonly seat: number;
  readonly kind: SeatKind;
  /** null = seat still free. */
  readonly name: string | null;
  readonly ready: boolean;
  /** false while the player's browser is disconnected (always true for the AI). */
  readonly connected: boolean;
  /** true once a deck was accepted for this seat. */
  readonly deckOk: boolean;
}

// ---------------------------------------------------------------- server -> client

export type ServerMessage =
  | { readonly type: "welcome"; readonly protocolVersion: number }
  | { readonly type: "state"; readonly state: GameState }
  | { readonly type: "prompt"; readonly text: string; readonly cardId: number | null }
  | {
      readonly type: "buttons";
      readonly okLabel: string | null;
      readonly cancelLabel: string | null;
      readonly okEnabled: boolean;
      readonly cancelEnabled: boolean;
      readonly focusOk: boolean;
    }
  /**
   * What the current prompt accepts and marks, from Forge's setSelection. Replaces the previous selection.
   * cardIds: cards a click is accepted on (pick between min and max). targets: players / stack items a click is
   * accepted on. chosen: what is marked so far. actionableIds: cards with something to do now (while paying mana:
   * usable mana sources). autoTapIds: subset of actionableIds the Auto button would tap.
   */
  | {
      readonly type: "selection";
      readonly cardIds: readonly number[];
      readonly min: number;
      readonly max: number;
      readonly targets: readonly EntityRef[];
      readonly chosen: readonly EntityRef[];
      readonly actionableIds: readonly number[];
      readonly autoTapIds: readonly number[];
    }
  | { readonly type: "request"; readonly requestId: number; readonly request: RequestPayload }
  | { readonly type: "requestCancelled"; readonly requestId: number }
  | { readonly type: "notice"; readonly level: "info" | "warning" | "error"; readonly title: string | null; readonly text: string }
  | { readonly type: "gameOver"; readonly winner: string | null }
  | { readonly type: "error"; readonly code: string; readonly text: string }
  | { readonly type: "pong" }
  /** Sent once after createRoom/joinRoom. Keep `token` to resume the seat after a lost connection. */
  | { readonly type: "joined"; readonly roomCode: string; readonly seat: number; readonly token: string }
  /** Room overview; sent to everyone in the room whenever a seat or the phase changes. */
  | { readonly type: "room"; readonly code: string; readonly phase: RoomPhase; readonly seats: readonly SeatState[] }
  /** Answer to setDeck. `text` = the reason when not ok (e.g. unknown card names). */
  | { readonly type: "deckResult"; readonly ok: boolean; readonly cardCount: number; readonly text: string | null };

export const SERVER_MESSAGE_TYPES = [
  "welcome",
  "joined",
  "room",
  "deckResult",
  "state",
  "prompt",
  "buttons",
  "selection",
  "request",
  "requestCancelled",
  "notice",
  "gameOver",
  "error",
  "pong",
] as const;

// ---------------------------------------------------------------- client -> server

export type ClientAction =
  | { readonly kind: "selectCard"; readonly cardId: number }
  | { readonly kind: "selectPlayer"; readonly playerId: number }
  /** Click on a stack item Forge offers as a target (selection.targets with kind "stack"). */
  | { readonly kind: "selectStackItem"; readonly stackId: number }
  | { readonly kind: "ok" }
  | { readonly kind: "cancel" }
  | { readonly kind: "useMana"; readonly color: ManaColor }
  /**
   * Where Forge stops to give you priority with an empty stack: phases in your own turn and in the
   * opponents' turns. Every other phase is skipped (Forge's YieldUpdate.SkipPhase). Forge still asks
   * whenever it needs a decision (attackers, blockers, targets) or something is on the stack.
   * Sent at game start (also after a reconnect) and on every change.
   */
  | { readonly kind: "setPhaseStops"; readonly ownTurn: readonly Phase[]; readonly opponentTurn: readonly Phase[] }
  /** Pass priority until the end of the turn (Forge's auto-pass; Forge's Cancel button disarms it). */
  | { readonly kind: "passUntilEndOfTurn" }
  | { readonly kind: "undo" }
  | { readonly kind: "concede" };
export const ACTION_KINDS = ["selectCard", "selectPlayer", "selectStackItem", "ok", "cancel", "useMana", "undo", "concede", "setPhaseStops", "passUntilEndOfTurn"] as const;

export type ClientMessage =
  /** Opens a room on seat 0. Decks are plain text lists ("4 Lightning Bolt"). `opponent: "ai"` fills seat 1 with the Forge AI (`aiDeck: null` = gateway default). */
  | { readonly type: "createRoom"; readonly playerName: string; readonly opponent: SeatKind; readonly aiDeck: string | null }
  /** Takes the free seat of a room. The code is case-insensitive. */
  | { readonly type: "joinRoom"; readonly code: string; readonly playerName: string }
  /** Re-attaches this connection to the seat the token was issued for. */
  | { readonly type: "resume"; readonly token: string }
  /** Deck as plain text list; only in the lobby. Answered with deckResult. */
  | { readonly type: "setDeck"; readonly deck: string }
  /** The game starts when every seat is ready. Only in the lobby. */
  | { readonly type: "setReady"; readonly ready: boolean }
  /** Gives up the seat (concedes a running game). */
  | { readonly type: "leaveRoom" }
  | { readonly type: "action"; readonly action: ClientAction }
  | { readonly type: "reply"; readonly requestId: number; readonly value: ReplyValue }
  | { readonly type: "ping" };

export const CLIENT_MESSAGE_TYPES = [
  "createRoom",
  "joinRoom",
  "resume",
  "setDeck",
  "setReady",
  "leaveRoom",
  "action",
  "reply",
  "ping",
] as const;

// ---------------------------------------------------------------- compile-time checks: lists == unions

type Equals<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type ProtocolListsMatch = [
  Assert<Equals<ServerMessage["type"], (typeof SERVER_MESSAGE_TYPES)[number]>>,
  Assert<Equals<ClientMessage["type"], (typeof CLIENT_MESSAGE_TYPES)[number]>>,
  Assert<Equals<RequestPayload["kind"], (typeof REQUEST_KINDS)[number]>>,
  Assert<Equals<ReplyValue["kind"], (typeof REPLY_KINDS)[number]>>,
  Assert<Equals<ClientAction["kind"], (typeof ACTION_KINDS)[number]>>,
];
