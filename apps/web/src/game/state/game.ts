import type {
  CardState,
  EntityRef,
  GameState,
  LogEntry,
  MatchInfo,
  RequestPayload,
  ServerMessage,
  DropTargets,
  DrawVote,
} from "@forge-table/protocol";
import { addNotice, type BoardSize, type NoticesPart } from "./notices.ts";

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

/** A coin flip (server message coinFlip) with a number that goes up with every flip. */
export type CoinFlipState = Omit<Extract<ServerMessage, { type: "coinFlip" }>, "type"> & { readonly id: number };

/** Dice Forge rolled (server message diceRoll, phase 056), numbered like coin flips. */
export type DiceRollState = Omit<Extract<ServerMessage, { type: "diceRoll" }>, "type"> & { readonly id: number };

/** A card flipped onto the battlefield (server message flipOntoBattlefield, phase 056), numbered like coin flips. */
export type CardFlipState = Omit<Extract<ServerMessage, { type: "flipOntoBattlefield" }>, "type"> & {
  readonly id: number;
};

/** A draw offer as the gateway sent it last (server message drawOffer). */
export interface DrawOfferState {
  readonly offererId: number;
  readonly votes: readonly DrawVote[];
  readonly result: "accepted" | "declined" | null;
}

/** The game at the table: what Forge shows and asks. */
export interface GamePart {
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
}

export const NO_GAME: GamePart = {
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
};

/** Whether you still have to answer this draw offer. */
export function drawOfferToAnswer(offer: DrawOfferState | null, youId: number | null): boolean {
  return (
    offer !== null && offer.result === null && offer.votes.some((v) => v.playerId === youId && v.vote === "pending")
  );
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

/** The messages that change the game. */
export type GameMessage = Extract<
  ServerMessage,
  {
    type:
      | "state"
      | "prompt"
      | "buttons"
      | "selection"
      | "request"
      | "requestCancelled"
      | "notice"
      | "coinFlip"
      | "diceRoll"
      | "flipOntoBattlefield"
      | "tip"
      | "tipTaken"
      | "gameEvents"
      | "drawOffer"
      | "boardLimit"
      | "gameLog"
      | "gameOver";
  }
>;

export function onGameMessage<S extends GamePart & NoticesPart>(before: S, message: GameMessage): S {
  const state = before.tip !== null && ENDS_TIP.has(message.type) ? { ...before, tip: null } : before;
  switch (message.type) {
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
  }
}
