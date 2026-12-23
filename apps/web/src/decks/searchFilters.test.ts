import { describe, expect, it } from "vitest";
import {
  NO_FILTERS,
  countFilters,
  hasFilters,
  parseSearch,
  setFilters,
  toggled,
  withColor,
  withColorMode,
  type SearchFilters,
} from "./searchFilters.ts";

const filters = (change: Partial<SearchFilters>): SearchFilters => ({ ...NO_FILTERS, ...change });

describe("search filters (phase 077)", () => {
  it.each<[Partial<SearchFilters>, string]>([
    [{ colors: "R" }, "c:r"],
    [{ colors: "C" }, "c:c"],
    [{ colors: "WU", colorMode: "any" }, "(c:w or c:u)"],
    [{ colors: "RC", colorMode: "any" }, "(c:r or c:c)"],
    [{ colors: "WU", colorMode: "all" }, "c:wu"],
    [{ colors: "WU", colorMode: "exact" }, "c=wu"],
    [{ colors: "R", colorMode: "exact" }, "c=r"],
    [{ colors: "WU", colorMode: "atMost" }, "c<=wu"],
    [{ colors: "U", multicolor: true }, "c:u c:m"],
    [{ mana: [2] }, "mv=2"],
    [{ mana: [0, 1, 2] }, "mv<=2"],
    [{ mana: [7] }, "mv>=7"],
    [{ mana: [5, 6, 7] }, "mv>=5"],
    [{ mana: [2, 3] }, "(mv=2 or mv=3)"],
    [{ mana: [1, 7] }, "(mv=1 or mv>=7)"],
    [{ types: ["instant", "sorcery"] }, "(t:instant or t:sorcery)"],
    [{ rarities: ["mythic"] }, "r:mythic"],
    [{ keywords: ["flying", "first strike"] }, 'kw:flying kw:"first strike"'],
    [
      { colors: "R", mana: [1], types: ["creature"], rarities: ["common", "uncommon"] },
      "c:r mv=1 t:creature (r:common or r:uncommon)",
    ],
  ])("writes %j as %s and reads it back", (change, text) => {
    expect(setFilters("", filters(change))).toBe(text);
    expect(parseSearch(text)).toEqual({ filters: filters(change), rest: "" });
  });

  it.each<[string, Partial<SearchFilters>, string]>([
    ["C=B M:1", { colors: "B", colorMode: "exact", mana: [1] }, ""],
    ["color:ur dragon", { colors: "UR", colorMode: "all" }, "dragon"],
    ["mv<3 t:goblin", { mana: [0, 1, 2] }, "t:goblin"],
    ["m<7", { mana: [0, 1, 2, 3, 4, 5, 6] }, ""],
    ["cmc>5", { mana: [6, 7] }, ""],
    ["r:m | t:elf", {}, "r:m | t:elf"],
    ["(r:r | r:m)", { rarities: ["rare", "mythic"] }, ""],
    ["kw:flying kw:cycling keyword=ward", { keywords: ["flying", "ward"] }, "kw:cycling"],
    // One term per row of buttons; the second one stays text.
    ["c:r c:g", { colors: "R" }, "c:g"],
    ["type:land and o:draw", { types: ["land"] }, "o:draw"],
  ])("reads %s", (text, change, rest) => {
    expect(parseSearch(text)).toEqual({ filters: filters(change), rest });
  });

  it.each([
    "bolt",
    "sword of fire and ice",
    "t:goblin or t:creature",
    "-c:r",
    "not c:r",
    "- (c:r or c:g)",
    "(c:r or t:land)",
    "(c:r or c:g",
    'o:"c:r t:land"',
    "(kw:flying or kw:reach)",
    "mv=8",
    "mv<=7",
    "mv>7",
    "mv!=2",
    "c:",
    "-",
    "(",
    ")",
    "",
  ])("leaves %j alone", (text) => {
    expect(parseSearch(text)).toEqual({ filters: NO_FILTERS, rest: text });
    expect(setFilters(text, NO_FILTERS)).toBe(text);
  });

  it("keeps the typed text and what it means", () => {
    const red = filters({ colors: "R" });
    expect(setFilters("bolt", red)).toBe("c:r bolt");
    expect(setFilters("t:goblin -c:g", red)).toBe("c:r t:goblin -c:g");
    // Without a shortcut the gateway looks for the whole phrase; next to one only in quotes.
    expect(setFilters("draw a card", red)).toBe('c:r "draw a card"');
    expect(setFilters('c:r "draw a card"', filters({ colors: "G" }))).toBe('c:g "draw a card"');
    expect(setFilters('c:r "draw a card"', NO_FILTERS)).toBe("draw a card");
    // Words typed one by one next to a filter stay words.
    expect(setFilters("c:r draw card", filters({ colors: "G" }))).toBe("c:g draw card");
    // "or" binds weaker than the filters.
    expect(setFilters("t:elf or t:goblin", red)).toBe("c:r (t:elf or t:goblin)");
    expect(setFilters("c:r (t:elf or t:goblin)", NO_FILTERS)).toBe("t:elf or t:goblin");
    expect(setFilters('t:elf or (t:goblin o:"dr', red)).toBe('c:r (t:elf or (t:goblin o:"dr"))');
  });

  it("switches single buttons", () => {
    const wu = withColor(withColor(NO_FILTERS, "U", "any"), "W", "any");
    expect(wu).toMatchObject({ colors: "WU", colorMode: "any" });
    expect(withColor(wu, "U", "any").colors).toBe("W");
    expect(withColor(wu, "C", "any").colors).toBe("WUC");
    // Colourless and a colour at once is only a choice, never one card.
    expect(withColor(wu, "C", "all").colors).toBe("C");
    expect(withColor(filters({ colors: "C" }), "R", "exact").colors).toBe("R");
    expect(withColorMode(withColor(wu, "C", "any"), "atMost")).toMatchObject({ colors: "WU", colorMode: "atMost" });
    expect(toggled([1, 2], 2)).toEqual([1]);
    expect(toggled([1], 3)).toEqual([1, 3]);
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(countFilters(filters({ colors: "R", multicolor: true, mana: [1, 2] }))).toBe(2);
  });
});
