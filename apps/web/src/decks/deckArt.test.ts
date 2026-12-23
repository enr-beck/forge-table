import { describe, expect, it } from "vitest";
import type { DraftCard } from "@forge-table/protocol";
import { firstKnown, guideCards, savedArt, savedArtNames } from "./deckArt.ts";

const card = (name: string, extra: Partial<DraftCard> = {}): DraftCard => ({
  name,
  manaCost: null,
  typeLine: "Creature",
  text: "",
  power: null,
  toughness: null,
  loyalty: null,
  rarity: "C",
  colors: "",
  setCode: "TST",
  imageKey: name,
  ...extra,
});
const known = (...cards: DraftCard[]) => Object.fromEntries(cards.map((c) => [c.name.toLowerCase(), c]));

describe("guideCards", () => {
  const guide = {
    plan: "Win.",
    cards: "[[Sanctifier|Hinterland Sanctifier]] and [[Amalia|Amalia Benavides Aguirre]].",
    tips: "Keep [[Elvish Archdruid]].",
  };

  it("takes the marked card that shares a word with the deck's name, else the first key card", () => {
    expect(guideCards("Abzan Amalia Lifegain", guide)).toEqual(["Amalia Benavides Aguirre"]);
    expect(guideCards("Mono Green Archdruids", guide)).toEqual(["Elvish Archdruid"]);
    expect(guideCards("Painflow [TST]", guide)).toEqual(["Hinterland Sanctifier"]);
  });

  it("tries the card a planeswalker deck is named after first", () => {
    expect(guideCards("Teferi, Timeless Voyager [M20]", guide)).toEqual([
      "Teferi, Timeless Voyager",
      "Hinterland Sanctifier",
    ]);
  });
});

describe("firstKnown", () => {
  it("skips names Forge does not know and waits for those not answered yet", () => {
    const cards = known(card("B"));
    expect(firstKnown(["A", "B"], cards, {})).toBeNull();
    expect(firstKnown(["A", "B"], cards, { a: true })).toBe("B");
    expect(firstKnown([], cards, {})).toBeNull();
  });
});

describe("savedArt", () => {
  const cards = known(
    card("Goblin Guide", { rarity: "R", rating: 60 }),
    card("Fury", { rarity: "M" }),
    card("Shock"),
    card("Mountain", { typeLine: "Basic Land — Mountain", rarity: "L" }),
    card("Sacred Foundry", { typeLine: "Land — Mountain Plains", rarity: "M" }),
  );
  const text = "4 Shock\n4 Goblin Guide\n2 Fury\n4 Sacred Foundry\n20 Mountain";

  it("shows the card of the deck's name, else the rarest that is no land", () => {
    expect(savedArt({ name: "Goblins", text }, cards)).toEqual(["Goblin Guide"]);
    expect(savedArt({ name: "Burn", text }, cards)).toEqual(["Fury"]);
    expect(savedArt({ name: "Burn", text }, {})).toEqual([]);
  });

  it("shows the commanders, and asks Forge for them only", () => {
    const deck = { name: "Elves", text: "99 Forest\nCommander\nTymna the Weaver\nThrasios, Triton Hero" };
    expect(savedArt(deck, {})).toEqual(["Tymna the Weaver", "Thrasios, Triton Hero"]);
    expect(savedArtNames(deck)).toEqual(["Tymna the Weaver", "Thrasios, Triton Hero"]);
  });

  it("shows the chosen card as long as it is in the deck", () => {
    expect(savedArt({ name: "Burn", text, art: "shock" }, cards)).toEqual(["Shock"]);
    expect(savedArtNames({ text, art: "Shock" })).toEqual(["Shock"]);
    expect(savedArt({ name: "Burn", text, art: "Counterspell" }, cards)).toEqual(["Fury"]);
  });
});
