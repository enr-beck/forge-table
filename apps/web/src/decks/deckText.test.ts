import { describe, expect, it } from "vitest";
import { changeCount, countCards, deckToText, isCommanderDeck, moveOne, parseDeckText } from "./deckText.ts";

describe("parseDeckText", () => {
  it("reads the gateway's line formats, comments and the sideboard", () => {
    const deck = parseDeckText(
      "# burn\n4 Lightning Bolt\n2x Shock\nGoblin Guide (ZEN) 126\n\n// comment\nSideboard:\n3 Pyroblast\n0 Nothing\n",
    );
    expect(deck.main).toEqual([
      { name: "Lightning Bolt", count: 4 },
      { name: "Shock", count: 2 },
      { name: "Goblin Guide", count: 1 },
    ]);
    expect(deck.sideboard).toEqual([{ name: "Pyroblast", count: 3 }]);
  });

  it("adds up the same card listed twice, ignoring case", () => {
    expect(parseDeckText("2 Mountain\r\n3 mountain").main).toEqual([{ name: "Mountain", count: 5 }]);
  });

  it("reads the Commander section (phase 039)", () => {
    const deck = parseDeckText("99 Mountain\nCommander:\n1 Krenko, Mob Boss");
    expect(deck.commander).toEqual([{ name: "Krenko, Mob Boss", count: 1 }]);
    expect(deck.main).toEqual([{ name: "Mountain", count: 99 }]);
    expect(isCommanderDeck("99 Mountain\nCommander\n1 Krenko, Mob Boss")).toBe(true);
    expect(isCommanderDeck("60 Mountain\nCommander\n")).toBe(false);
  });

  it("reads a single slash between name halves as Forge's double slash", () => {
    const deck = parseDeckText(
      "1 Roaring Furnace / Steaming Sauna (DSK) 230\n1 Fire // Ice\n1 Summon: Choco/Mog\n1 SP//dr, Piloted by Peni",
    );
    expect(deck.main.map((e) => e.name)).toEqual([
      "Roaring Furnace // Steaming Sauna",
      "Fire // Ice",
      "Summon: Choco/Mog",
      "SP//dr, Piloted by Peni",
    ]);
  });

  it("switches back to the main deck after a Deck header", () => {
    const deck = parseDeckText("Sideboard\n1 Shock\nDeck\n1 Mountain");
    expect(deck.main).toEqual([{ name: "Mountain", count: 1 }]);
    expect(deck.sideboard).toEqual([{ name: "Shock", count: 1 }]);
  });
});

describe("deck changes", () => {
  const deck = parseDeckText("4 Lightning Bolt\n20 Mountain\nSideboard\n2 Pyroblast");

  it("writes the text back in the same format", () => {
    expect(deckToText(deck)).toBe("4 Lightning Bolt\n20 Mountain\n\nSideboard\n2 Pyroblast\n");
    expect(parseDeckText(deckToText(deck))).toEqual(deck);
    expect(deckToText({ main: [], sideboard: [], commander: [], signature: [] })).toBe("");
  });

  it("adds and removes copies; the last copy removes the line", () => {
    const more = changeCount(deck, "main", "Shock", 1);
    expect(more.main.at(-1)).toEqual({ name: "Shock", count: 1 });
    expect(changeCount(more, "main", "Shock", -1).main).toEqual(deck.main);
    expect(changeCount(deck, "main", "Lightning Bolt", 1).main[0]).toEqual({ name: "Lightning Bolt", count: 5 });
    expect(changeCount(deck, "main", "Nothing", -1)).toEqual(deck);
  });

  it("moves one copy between main deck and sideboard", () => {
    const moved = moveOne(deck, "main", "Lightning Bolt");
    expect(moved.main[0]).toEqual({ name: "Lightning Bolt", count: 3 });
    expect(moved.sideboard).toContainEqual({ name: "Lightning Bolt", count: 1 });
    expect(moveOne(deck, "sideboard", "Shock")).toBe(deck);
    expect(countCards(moved.main) + countCards(moved.sideboard)).toBe(26);
  });

  it("moves a card into the Commander section and writes it after the sideboard", () => {
    const krenko = moveOne(changeCount(deck, "main", "Krenko, Mob Boss", 1), "main", "Krenko, Mob Boss", "commander");
    expect(krenko.commander).toEqual([{ name: "Krenko, Mob Boss", count: 1 }]);
    expect(deckToText(krenko)).toBe(
      "4 Lightning Bolt\n20 Mountain\n\nSideboard\n2 Pyroblast\n\nCommander\n1 Krenko, Mob Boss\n",
    );
    expect(moveOne(krenko, "commander", "Krenko, Mob Boss").main.at(-1)).toEqual({
      name: "Krenko, Mob Boss",
      count: 1,
    });
  });

  it("reads and writes an Oathbreaker deck's Signature Spell section (phase 043)", () => {
    const text = "58 Mountain\n\nCommander\n1 Chandra, Torch of Defiance\n\nSignature Spell\n1 Lightning Bolt\n";
    const oathbreaker = parseDeckText(text);
    expect(oathbreaker.commander).toEqual([{ name: "Chandra, Torch of Defiance", count: 1 }]);
    expect(oathbreaker.signature).toEqual([{ name: "Lightning Bolt", count: 1 }]);
    expect(parseDeckText("signature spell:\n1 Lightning Bolt").signature).toHaveLength(1);
    expect(deckToText(oathbreaker)).toBe(text);
    expect(isCommanderDeck(text)).toBe(true);
    expect(isCommanderDeck("Signature Spell\n1 Lightning Bolt")).toBe(true);
    expect(moveOne(oathbreaker, "signature", "Lightning Bolt").main).toContainEqual({
      name: "Lightning Bolt",
      count: 1,
    });
  });
});
