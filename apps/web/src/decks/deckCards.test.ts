import { describe, expect, it } from "vitest";
import type { DraftCard } from "@forge-table/protocol";
import { spellLayout } from "./deckCards.ts";
import { fixture } from "../test/fixtures.ts";

const card = (name: string, manaValue: number, typeLine = "Creature"): DraftCard => {
  const [base] = fixture("cardSearch").cards;
  if (!base) throw new Error("no card in the fixture");
  return { ...base, name, manaValue, typeLine };
};

const cards = [
  card("Zero", 0, "Artifact"),
  card("One", 1),
  card("Three", 3, "Instant"),
  card("Six", 6),
  card("Nine", 9, "Artifact Creature"),
  card("Land", 0, "Land"),
];
const known = Object.fromEntries(cards.map((c) => [c.name.toLowerCase(), c]));
const entries = ["Unknown", "Land", "Nine", "Six", "One", "Zero", "Three"].map((name) => ({ name, count: 1 }));
const shown = (byType: boolean) => {
  const layout = spellLayout(entries, known, byType);
  return {
    columns: layout.columns,
    rows: layout.rows.map((row) => [row.group, row.cells.map((cell) => cell.map((e) => e.name))]),
    lands: layout.lands.map((e) => e.name),
    other: layout.other.map((e) => e.name),
  };
};

describe("spellLayout", () => {
  it("sorts spells into columns by mana value, lands and cards not known yet apart", () => {
    expect(shown(false)).toEqual({
      columns: ["0-1", "3", "6+"],
      rows: [[null, [["Zero", "One"], ["Three"], ["Six", "Nine"]]]],
      lands: ["Land"],
      other: ["Unknown"],
    });
  });

  it("gives each card type a row with the same columns", () => {
    expect(shown(true).rows).toEqual([
      ["creature", [["One"], [], ["Six", "Nine"]]],
      ["instant", [[], ["Three"], []]],
      ["artifact", [["Zero"], [], []]],
    ]);
  });
});
