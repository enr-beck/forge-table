import { describe, expect, it } from "vitest";
import { DECKS_KEY } from "../decks/deckStore.ts";
import { FAVOURITES_KEY } from "../decks/favourites.ts";
import { joiningBase, mergeProfiles, PROFILE_KEYS, sameProfile } from "./merge.ts";
import { displayCode, secretOf } from "./code.ts";

const SOUNDS = "forge-table.sounds";
const ZOOM = "forge-table.handZoom";
const deck = (id: string, updatedAt = 1) => ({ id, name: id, text: "", format: null, updatedAt });
const decks = (...all: ReturnType<typeof deck>[]) => ({ [DECKS_KEY]: JSON.stringify(all) });
const ids = (data: Readonly<Record<string, string>>) =>
  (JSON.parse(data[DECKS_KEY] ?? "[]") as { id: string; updatedAt: number }[]).map((d) => `${d.id}${d.updatedAt}`);

describe("merging two browsers' settings (phase 065)", () => {
  it("takes each entry from whoever changed it, this browser if both did", () => {
    const base = { [SOUNDS]: "on", [ZOOM]: "100" };
    expect(mergeProfiles(base, { ...base, [SOUNDS]: "off" }, { ...base, [ZOOM]: "120" })).toEqual({
      [SOUNDS]: "off",
      [ZOOM]: "120",
    });
    expect(mergeProfiles(base, { ...base, [ZOOM]: "80" }, { ...base, [ZOOM]: "120" })[ZOOM]).toBe("80");
  });

  it("a setting put back to its default stays so", () => {
    expect(mergeProfiles({ [SOUNDS]: "off" }, {}, { [SOUNDS]: "off" })).toEqual({});
    expect(mergeProfiles({ [SOUNDS]: "off" }, { [SOUNDS]: "off" }, {})).toEqual({});
  });

  it("puts decks together: new ones of both, deleted ones gone, the later change of the same deck", () => {
    const base = decks(deck("a"), deck("b"), deck("c"));
    const local = decks(deck("a", 5), deck("c"), deck("mine"));
    const remote = decks(deck("a", 9), deck("b"), deck("c", 2), deck("theirs"));
    expect(ids(mergeProfiles(base, local, remote))).toEqual(["a9", "c2", "mine1", "theirs1"]);
  });

  it("a changed deck survives its deletion in the other browser", () => {
    expect(ids(mergeProfiles(decks(deck("a")), decks(), decks(deck("a", 3))))).toEqual(["a3"]);
    expect(ids(mergeProfiles(decks(deck("a")), decks(deck("a", 3)), decks()))).toEqual(["a3"]);
  });

  it("a browser that joins takes the profile's settings and adds its own decks and favourites", () => {
    const local = { [SOUNDS]: "off", ...decks(deck("mine")), [FAVOURITES_KEY]: '["saved:mine"]' };
    const remote = { [SOUNDS]: "on", ...decks(deck("theirs")), [FAVOURITES_KEY]: '["saved:theirs"]' };
    const merged = mergeProfiles(joiningBase(local), local, remote);
    expect(merged[SOUNDS]).toBe("on");
    expect(ids(merged)).toEqual(["mine1", "theirs1"]);
    expect(merged[FAVOURITES_KEY]).toBe('["saved:mine","saved:theirs"]');
  });

  it("leaves entries of a newer client alone", () => {
    expect(mergeProfiles({}, {}, { "forge-table.future": "x" })).toEqual({ "forge-table.future": "x" });
    expect(sameProfile({ a: "1" }, { a: "1", b: "2" })).toBe(false);
  });

  it("holds every key once and no session tokens", () => {
    expect(new Set(PROFILE_KEYS).size).toBe(PROFILE_KEYS.length);
    expect(PROFILE_KEYS.filter((key) => /token|profile|watching/i.test(key))).toEqual([]);
  });
});

describe("personal code", () => {
  it("shows the name in front and reads the code however it is typed", () => {
    expect(displayCode("Enrico B", "K7QM3XPD9RTV")).toBe("EnricoB-K7QM-3XPD-9RTV");
    expect(displayCode(null, "K7QM3XPD9RTV")).toBe("K7QM-3XPD-9RTV");
    for (const typed of ["EnricoB-K7QM-3XPD-9RTV", " k7qm 3xpd 9rtv ", "Jörg-K7QM3XPD9RTV"]) {
      expect(secretOf(typed)).toBe("K7QM3XPD9RTV");
    }
    expect(secretOf("Enrico")).toBeNull();
  });
});
