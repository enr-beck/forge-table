import { afterEach, describe, expect, it } from "vitest";
import type { CardState, GameState, PlayerState } from "@forge-table/protocol";
import { fixtureState } from "../test/fixtures.ts";
import {
  addDrawn,
  DRAWN_PLACE_KEY,
  drawnCardIds,
  hiddenDraws,
  loadDrawnPlace,
  nextDrawn,
  NO_DRAWS,
  saveDrawnPlace,
} from "./drawnCards.ts";

afterEach(() => localStorage.clear());

const you = fixtureState.players[0]!;
const opponent = fixtureState.players[1]!;
const card = (id: number): CardState => ({ ...you.hand[0]!, id });
const state = (own: Partial<PlayerState>, other: Partial<PlayerState> = {}, turn = 3): GameState => ({
  ...fixtureState,
  turn,
  players: [
    { ...you, librarySize: 40, hand: [card(1)], ...own },
    { ...opponent, librarySize: 40, handSize: 3, ...other },
  ],
});

describe("drawnCardIds", () => {
  const before = state({});

  it("finds the cards that are new in the hand while the library got smaller", () => {
    expect(drawnCardIds(before, state({ librarySize: 38, hand: [card(1), card(2), card(3)] }))).toEqual([2, 3]);
  });

  it("ignores cards that come back from the table, also when a card is drawn at the same time", () => {
    const board = state({ graveyard: [card(7)] });
    expect(drawnCardIds(board, state({ graveyard: [], hand: [card(1), card(7)] }))).toEqual([]);
    expect(drawnCardIds(board, state({ librarySize: 39, hand: [card(1), card(7), card(8)] }))).toEqual([8]);
  });

  it("ignores milling, a new game of the match and a spectator's table", () => {
    const drawn = { librarySize: 39, hand: [card(1), card(2)] };
    expect(drawnCardIds(before, state({ librarySize: 37 }))).toEqual([]);
    expect(drawnCardIds(before, state(drawn, {}, 1))).toEqual([]);
    expect(drawnCardIds({ ...before, youId: null }, { ...state(drawn), youId: null })).toEqual([]);
  });
});

describe("hiddenDraws", () => {
  it("counts the other players' draws from library and hand size only, never yours", () => {
    const now = state({ librarySize: 39, handSize: you.handSize + 1 }, { librarySize: 38, handSize: 5 });
    expect(hiddenDraws(state({}), now)).toEqual([{ playerId: opponent.id, count: 2 }]);
  });

  it("ignores milling and cards returned to the hand", () => {
    expect(hiddenDraws(state({}), state({}, { librarySize: 35 }))).toEqual([]);
    expect(hiddenDraws(state({}), state({}, { handSize: 4 }))).toEqual([]);
  });
});

describe("the queue of drawn cards", () => {
  it("collects what is drawn during a flight into one next group", () => {
    let queue = addDrawn(NO_DRAWS, [1]);
    expect(queue).toEqual({ key: 1, shown: [1], waiting: [] });
    queue = addDrawn(addDrawn(queue, [2]), [3]);
    expect(queue).toEqual({ key: 1, shown: [1], waiting: [2, 3] });
    queue = nextDrawn(queue);
    expect(queue).toEqual({ key: 2, shown: [2, 3], waiting: [] });
    expect(nextDrawn(queue).shown).toEqual([]);
  });
});

it("the setting is remembered; anything unknown means the middle", () => {
  expect(loadDrawnPlace()).toBe("center");
  saveDrawnPlace("edge");
  expect(loadDrawnPlace()).toBe("edge");
  localStorage.setItem(DRAWN_PLACE_KEY, "nowhere");
  expect(loadDrawnPlace()).toBe("center");
});
