import type { GameState } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";
import { cardIndex } from "./display.ts";

/**
 * The cards that came from your library into your hand between two states, in hand order: new in your hand, visible
 * nowhere before, and your library got smaller. Only compares what Forge sent, for the animation (DrawnCards.tsx).
 * Nothing for spectators, and nothing when a new game of the match has started.
 */
export function drawnCardIds(before: GameState, now: GameState): number[] {
  if (now.youId === null || now.youId !== before.youId || now.turn < before.turn) return [];
  const was = before.players.find((p) => p.id === now.youId);
  const is = now.players.find((p) => p.id === now.youId);
  if (!was || !is || is.librarySize >= was.librarySize) return [];
  const known = new Set([...cardIndex(before).keys(), ...before.stack.map((s) => s.sourceCardId)]);
  return is.hand.filter((c) => !c.hidden && !known.has(c.id)).map((c) => c.id);
}

/** Which drawn cards are on their way: `shown` now, `waiting` until those have landed. */
export interface DrawQueue {
  /** Counts the groups shown, so that each one is a new animation. */
  readonly key: number;
  readonly shown: readonly number[];
  readonly waiting: readonly number[];
}

export const NO_DRAWS: DrawQueue = { key: 0, shown: [], waiting: [] };

/** Cards drawn while others are on their way wait and then come together, so several draws never add up to a long wait. */
export function addDrawn(queue: DrawQueue, ids: readonly number[]): DrawQueue {
  if (ids.length === 0) return queue;
  return queue.shown.length === 0
    ? { key: queue.key + 1, shown: ids, waiting: [] }
    : { ...queue, waiting: [...queue.waiting, ...ids] };
}

/** The shown cards have landed: the waiting ones are next. */
export function nextDrawn(queue: DrawQueue): DrawQueue {
  return { key: queue.key + 1, shown: queue.waiting, waiting: [] };
}

/** Another player drew `count` cards; more than MAX_HIDDEN at once are not told apart anyway. */
export interface HiddenDraw {
  readonly playerId: number;
  readonly count: number;
}

const MAX_HIDDEN = 7;

/** Draws of everybody but you between two states: the library got smaller and the hand larger. */
export function hiddenDraws(before: GameState, now: GameState): HiddenDraw[] {
  if (now.turn < before.turn) return [];
  return now.players.flatMap((is) => {
    const was = before.players.find((p) => p.id === is.id);
    if (!was || is.id === now.youId) return [];
    const count = Math.min(was.librarySize - is.librarySize, is.handSize - was.handSize, MAX_HIDDEN);
    return count > 0 ? [{ playerId: is.id, count }] : [];
  });
}

/** Setting "Drawn cards": where they are shown large on their way into your hand, or no animation at all. */
export const DRAWN_PLACES = ["center", "edge", "off"] as const;
export type DrawnPlace = (typeof DRAWN_PLACES)[number];

export const DRAWN_PLACE_KEY = "forge-table.drawnCards";

export function loadDrawnPlace(): DrawnPlace {
  const stored = readStored("local", DRAWN_PLACE_KEY);
  return DRAWN_PLACES.find((p) => p === stored) ?? "center";
}

export function saveDrawnPlace(place: DrawnPlace): void {
  writeStored("local", DRAWN_PLACE_KEY, place);
}

/** Flight to where the card is shown and on into the hand (ms); how long it stays there: Timings.drawn. */
export const DRAW_IN_MS = 450;
export const DRAW_OUT_MS = 400;
/** Several cards leave the library one after the other. */
export const DRAW_STAGGER_MS = 120;
/** Another player's card, face down and without a stop. */
export const OPPONENT_DRAW_MS = 700;
