import { describe, expect, it } from "vitest";
import type { DraftCard } from "@forge-table/protocol";
import { deckCount, draftCardState, pickLogFileName, secondsLeft, sortedPoolIndices } from "./draft.ts";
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
  it("shows a draft card as a printed card state", () => {
    const s = draftCardState(card("Bear", "G"), 3);
    expect(s).toMatchObject({ id: 3, hidden: false, name: "Bear", power: 2, toughness: null, tapped: false });
  });

  it("sorts the pool by colour group, then name, keeping the gateway's indices", () => {
    const pool = [card("Zebra", "G"), card("Golem", ""), card("Angel", "W"), card("Gold", "WU"), card("Ant", "G")];
    expect(sortedPoolIndices(pool)).toEqual([2, 4, 0, 3, 1]);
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
