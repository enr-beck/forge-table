import { describe, expect, it } from "vitest";
import type { DraftCard } from "@forge-table/protocol";
import {
  byRating,
  deckCount,
  draftCardState,
  pickLogFileName,
  secondsLeft,
  sortedPackIndices,
  sortedPoolIndices,
  stackCopies,
} from "./draft.ts";
import { fixture } from "../test/fixtures.ts";

const card = (name: string, colors: string): DraftCard => ({
  name,
  manaCost: null,
  typeLine: "Creature - Test",
  text: "",
  power: "2",
  toughness: "*",
  loyalty: null,
  rarity: "C",
  colors,
  setCode: "FDN",
  imageKey: null,
});

describe("draft helpers", () => {
  it("phase 058: sorts by Forge's score, unranked cards last, ties in the given order", () => {
    const cards = [
      { ...card("A", "G"), rating: 40 },
      { ...card("B", "G"), rating: null },
      { ...card("C", "G"), rating: 90 },
      card("D", "G"), // older gateway: no field
      { ...card("E", "G"), rating: 40 },
      { ...card("F", "G"), rating: 0 },
    ];
    expect(byRating(cards, [4, 3, 2, 1, 0, 5])).toEqual([2, 4, 0, 5, 3, 1]);
  });

  it("shows a draft card as a printed card state", () => {
    const s = draftCardState(card("Bear", "G"), 3);
    expect(s).toMatchObject({ id: 3, hidden: false, name: "Bear", power: 2, toughness: null, tapped: false });
  });

  it("passes the gateway's frame colours on to the art-only face, plain frame from an older gateway", () => {
    expect(draftCardState({ ...card("Bolt", "R"), frameColors: "R" }, 0).frameColors).toBe("R");
    expect(draftCardState(card("Bear", "G"), 0).frameColors).toBeNull();
  });

  it("sorts the pool by colour group, then name, keeping the gateway's indices", () => {
    const pool = [card("Zebra", "G"), card("Golem", ""), card("Angel", "W"), card("Gold", "WU"), card("Ant", "G")];
    expect(sortedPoolIndices(pool)).toEqual([2, 4, 0, 3, 1]);
  });

  it("puts lands at the end of the pool, after colourless cards", () => {
    const land = (name: string, typeLine: string) => ({ ...card(name, ""), typeLine });
    const pool = [land("Cave", "Land"), card("Golem", ""), land("Forest", "Basic Land - Forest"), card("Ant", "G")];
    expect(sortedPoolIndices(pool)).toEqual([3, 1, 0, 2]);
  });

  it("sorts a pack by rarity, rarest first, then colour and name, keeping the gateway's indices", () => {
    const rated = (name: string, colors: string, rarity: string) => ({ ...card(name, colors), rarity });
    const pack = [
      rated("Forest", "", "L"),
      rated("Bear", "G", "C"),
      rated("Odd", "W", "?"),
      rated("Angel", "W", "C"),
      rated("Trick", "U", "U"),
      rated("Dragon", "R", "M"),
      rated("Bonus", "B", "S"),
      rated("Knight", "W", "R"),
    ];
    expect(sortedPackIndices(pack)).toEqual([5, 7, 6, 4, 3, 1, 0, 2]);
  });

  it("stacks copies of a card by name, keeping order and indices", () => {
    const pool = [card("Bear", "G"), card("Ant", "G"), card("Bear", "G"), card("Bear", "G")];
    expect(stackCopies(pool, [1, 0, 2, 3])).toEqual([[1], [0, 2, 3]]);
    expect(stackCopies(pool, [3])).toEqual([[3]]);
  });

  it("counts deck cards and timer seconds", () => {
    expect(deckCount(new Set([1, 4, 7]), [0, 0, 8, 0, 9])).toBe(20);
    const pack = { ...fixture("draftPack"), receivedAt: 10_000 };
    expect(secondsLeft(pack, 10_000)).toBe(45);
    expect(secondsLeft(pack, 25_400)).toBe(30);
    expect(secondsLeft(pack, 99_000)).toBe(0);
    expect(secondsLeft({ ...pack, secondsLeft: null }, 0)).toBeNull();
  });

  it("names the pick log after set and seed", () => {
    expect(pickLogFileName(fixture("draftLog").log)).toBe("draft-FDN-3F2A09C1D4E5B677.json");
  });
});
