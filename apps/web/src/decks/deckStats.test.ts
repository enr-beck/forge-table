import { afterEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { mergeProfiles } from "../profile/merge.ts";
import { fixture, serverMessages } from "../test/fixtures.ts";
import { initialState, type ClientState } from "../game/reducer.ts";
import {
  addGame,
  DECK_STATS_KEY,
  deckKeyOf,
  loadGames,
  recordsOf,
  reloadDeckStats,
  rememberPreconTexts,
  resetDeckStats,
  winRate,
  type PlayedGame,
} from "./deckStats.ts";
import { newDeck } from "./deckStore.ts";
import { sampleDecks } from "./sampleDecks.ts";
import { PLAYED_DECK_KEY, useRecordGame } from "./useRecordGame.ts";

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  reloadDeckStats();
});

const game = (id: string, extra: Partial<PlayedGame> = {}): PlayedGame => ({
  id,
  deck: "saved:a",
  against: "ai",
  result: "won",
  at: 1,
  ...extra,
});

describe("wins and losses per deck (phase 071)", () => {
  it("sums up per deck, friends and AI apart", () => {
    const records = recordsOf([
      game("1"),
      game("2", { result: "lost", at: 5 }),
      game("3", { against: "friends", result: "drawn" }),
      game("4", { deck: "sample:x" }),
    ]);
    expect(records.get("saved:a")).toEqual({
      ai: { won: 1, lost: 1, drawn: 0 },
      friends: { won: 0, lost: 0, drawn: 1 },
      last: 5,
    });
    expect(winRate({ won: 2, lost: 1, drawn: 5 })).toBe(67);
    expect(winRate({ won: 0, lost: 0, drawn: 1 })).toBeNull();
  });

  it("counts a game once, resets one deck, skips broken entries", () => {
    addGame(game("1"));
    addGame(game("1", { result: "lost" }));
    addGame(game("2", { deck: "saved:b" }));
    expect(loadGames().map((g) => `${g.id}${g.result}`)).toEqual(["1won", "2won"]);
    resetDeckStats("saved:a");
    expect(loadGames().map((g) => g.id)).toEqual(["2"]);
    localStorage.setItem(DECK_STATS_KEY, JSON.stringify([game("3"), { id: "4" }, null]));
    expect(loadGames().map((g) => g.id)).toEqual(["3"]);
  });

  it("two devices with one personal code add up their games, and a reset reaches the other", () => {
    const list = (...games: PlayedGame[]) => ({ [DECK_STATS_KEY]: JSON.stringify(games) });
    const merged = mergeProfiles(
      list(game("1"), game("2")),
      list(game("2"), game("3")),
      list(game("1"), game("2"), game("4")),
    );
    expect((JSON.parse(merged[DECK_STATS_KEY] ?? "") as PlayedGame[]).map((g) => g.id)).toEqual(["2", "3", "4"]);
  });

  it("knows own decks, sample decks and precons by their unchanged text", () => {
    const own = newDeck("Mine", "4 Shock");
    const sample = sampleDecks[0]!;
    rememberPreconTexts({ p1: "1 Sol Ring", p2: null });
    expect(deckKeyOf("4 Shock", [own])).toBe(`saved:${own.id}`);
    expect(deckKeyOf(sample.text, [own])).toBe(`sample:${sample.id}`);
    expect(deckKeyOf("1 Sol Ring", [own])).toBe("precon:p1");
    expect(deckKeyOf("4 Shocks", [own])).toBeNull();
  });
});

describe("recording a finished game", () => {
  const base = fixture("state").state;
  const [me, other] = [base.players.find((p) => p.id === base.youId)!, base.players.find((p) => p.id !== base.youId)!];
  const room = { ...fixture("room"), code: "ABCDEF", puzzle: null, scenario: null };
  const [human, ai] = [
    { ...room.seats[0]!, seat: 0, kind: "human" as const },
    { ...room.seats[0]!, seat: 1, kind: "ai" as const },
  ];

  function record(change: Partial<ClientState>, options: { out?: boolean; others?: readonly boolean[] } = {}) {
    sessionStorage.setItem(PLAYED_DECK_KEY, "saved:a");
    const opponents = (options.others ?? [false]).map((out, i) => ({ ...other, id: 100 + i, name: `O${i}`, out }));
    const players = [{ ...me, out: options.out ?? false }, ...opponents];
    const state: ClientState = {
      ...initialState,
      seat: 0,
      room: { ...room, seats: [human, ai] },
      game: { ...base, players },
      ...change,
    };
    const { rerender } = renderHook(() => useRecordGame(state));
    rerender();
    return loadGames().map((g) => `${g.against} ${g.result}`);
  }
  const over = (winner: string | null) => ({ gameOver: { winner, match: null, nextGameSent: false } });

  it("won, lost and drawn as Forge says", () => {
    expect(record({})).toEqual([]);
    expect(record(over(me.name))).toEqual(["ai won"]);
    localStorage.clear();
    expect(record(over("O0"))).toEqual(["ai lost"]);
    localStorage.clear();
    expect(record(over(null))).toEqual(["ai drawn"]);
  });

  it("another person at the table makes it a game against friends", () => {
    expect(
      record({ ...over(me.name), room: { ...room, seats: [human, { ...human, seat: 1 }, { ...ai, seat: 2 }] } }),
    ).toEqual(["friends won"]);
  });

  it("out while the others play on is a loss; out with one other left waits for Forge's result", () => {
    expect(record({}, { out: true, others: [false] })).toEqual([]);
    expect(record({}, { out: true, others: [false, false] })).toEqual(["ai lost"]);
    localStorage.clear();
    expect(record(over(null), { out: true, others: [false, false] })).toEqual(["ai lost"]);
    localStorage.clear();
    expect(record(over(null), { out: true, others: [true] })).toEqual(["ai drawn"]);
  });

  it("does not count puzzles, watched games or a deck that is none of the lists'", () => {
    const puzzle = serverMessages.flatMap((m) => (m.type === "room" && m.puzzle ? [m.puzzle] : []))[0]!;
    expect(record({ ...over(me.name), room: { ...room, seats: [human, ai], puzzle } })).toEqual([]);
    expect(record({ ...over(me.name), watching: { roomCode: "ABCDEF", name: "x" } })).toEqual([]);
    sessionStorage.clear();
    const state = { ...initialState, seat: 0, room, game: base, ...over(me.name) };
    renderHook(() => useRecordGame(state));
    expect(loadGames()).toEqual([]);
  });
});
