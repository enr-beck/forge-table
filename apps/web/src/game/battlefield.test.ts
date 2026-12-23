import { describe, expect, it } from "vitest";
import type { CardState } from "@forge-table/protocol";
import {
  attackPiles,
  battlefieldLines,
  battlefieldRows,
  CARD_RATIO,
  fitCardWidth,
  MAX_CARD,
  type Slot,
} from "./battlefield.ts";
import { fixtureState } from "../test/fixtures.ts";

const bears: CardState = { ...fixtureState.players[1]!.battlefield[0]!, tapped: false };
const creature = (id: number, more: Partial<CardState> = {}): CardState => ({ ...bears, id, ...more });
const permanent = (id: number, typeLine: string | null, more: Partial<CardState> = {}): CardState =>
  creature(id, { name: typeLine, typeLine, power: null, toughness: null, ...more });
const ids = (slots: readonly Slot[]) => slots.map((s) => s.card.id);
const NO_ROLES = new Map();

describe("battlefieldRows", () => {
  it("creatures in front, lands and everything else behind", () => {
    const rows = battlefieldRows(
      [
        permanent(1, "Basic Land - Forest"),
        creature(2),
        permanent(3, "Enchantment"),
        creature(4, { name: "Dryad Arbor", typeLine: "Land Creature - Forest Dryad" }),
        permanent(5, null, { hidden: true, faceDown: true }),
      ],
      NO_ROLES,
    );
    expect(ids(rows.creatures)).toEqual([2, 4, 5]);
    expect(ids(rows.lands)).toEqual([1]);
    expect(ids(rows.others)).toEqual([3]);
  });

  it("equal cards share a pile, tapped ones get their own", () => {
    const land = (id: number, tapped: boolean) => permanent(id, "Basic Land - Forest", { tapped });
    const { lands } = battlefieldRows([land(1, false), land(2, true), land(3, false)], NO_ROLES);
    expect(ids(lands)).toEqual([1, 3, 2]);
    expect(lands.map((s) => s.shift === null)).toEqual([true, false, true]);
    expect(lands[2]!.width).toBeGreaterThan(1);
    expect(lands[2]!.width).toBeLessThan(CARD_RATIO);
  });

  it("a creature with a granted keyword gets its own pile", () => {
    const flying = bears.keywords.slice(0, 1);
    const { creatures } = battlefieldRows(
      [creature(1, { keywords: [] }), creature(2, { keywords: flying }), creature(3, { keywords: [] })],
      NO_ROLES,
    );
    expect(ids(creatures)).toEqual([1, 3, 2]);
    expect(creatures.map((s) => s.shift === null)).toEqual([true, false, true]);
  });

  it("creatures in combat and face-down cards stand alone", () => {
    const { creatures } = battlefieldRows(
      [creature(1), creature(2), creature(3, { faceDown: true }), creature(4, { faceDown: true })],
      new Map([
        [1, "attacking"],
        [2, "attacking"],
      ]),
    );
    expect(creatures.every((s) => s.shift === null)).toBe(true);
  });

  it("attachments lie behind their host and follow it into its row", () => {
    const { creatures, others } = battlefieldRows(
      [
        permanent(2, "Enchantment - Aura", { attachedToId: 1 }),
        creature(3),
        creature(1),
        permanent(4, "Enchantment - Aura", { attachedToId: 99 }),
      ],
      NO_ROLES,
    );
    expect(ids(creatures)).toEqual([3, 2, 1]);
    expect(creatures[2]!.shift).toBeLessThan(0);
    expect(ids(others)).toEqual([4]); // its host is on another battlefield
  });

  it("cards shrink until the row fits", () => {
    const { creatures } = battlefieldRows(
      Array.from({ length: 10 }, (_, i) => creature(i, { name: `C${i}` })),
      NO_ROLES,
    );
    expect(fitCardWidth(creatures.slice(0, 1), { width: 1000, height: 140 }, 10)).toBeCloseTo(140 / CARD_RATIO);
    expect(fitCardWidth(creatures, { width: 600, height: 140 }, 10)).toBe(50);
  });
});

describe("battlefieldLines", () => {
  const space = { width: 1400, height: 300, outerCover: 250, gap: 10, frame: 14, minCard: 44 };
  const kinds = (lines: ReturnType<typeof battlefieldLines>) => lines.map((l) => l.kind);
  const named = (n: number, from: number, typeLine: string | null) =>
    Array.from({ length: n }, (_, i) => permanent(from + i, typeLine, { name: `P${from + i}` }));
  const someCreatures = Array.from({ length: 5 }, (_, i) => creature(i, { name: `C${i}` }));

  it("two lines on an ordinary board: creatures, then lands beside other permanents", () => {
    const rows = battlefieldRows([...someCreatures, ...named(5, 100, "Land"), ...named(3, 200, "Artifact")], NO_ROLES);
    const lines = battlefieldLines(rows, space);
    expect(kinds(lines)).toEqual(["front", "back"]);
    expect(lines[1]!.groups.map((g) => g.length)).toEqual([5, 3]);
    expect(lines.reduce((sum, l) => sum + l.height, 0)).toBeLessThanOrEqual(space.height + 0.01);
  });

  it("few cards lie in a single line and are clearly larger", () => {
    const board = [...someCreatures.slice(0, 2), ...named(2, 100, "Land"), ...named(1, 200, "Artifact")];
    const lines = battlefieldLines(battlefieldRows(board, NO_ROLES), space);
    expect(kinds(lines)).toEqual(["single"]);
    expect(lines[0]!.groups.map(ids)).toEqual([[100, 101], [0, 1], [200]]);
    // Two lines would leave each card at most half the height.
    expect(lines[0]!.maxCard).toBeGreaterThan((1.2 * space.height) / 2 / CARD_RATIO);
  });

  it("a single line stays one, with the same largest card, while cards are tapped or attack", () => {
    const board = (tapped: number) =>
      [creature(1), creature(2), permanent(3, "Land"), permanent(4, "Land"), permanent(5, "Artifact")].map((c, i) => ({
        ...c,
        tapped: i < tapped,
      }));
    const plan = (tapped: number, roles: Parameters<typeof battlefieldRows>[1] = NO_ROLES) =>
      battlefieldLines(battlefieldRows(board(tapped), roles), space).map((l) => [l.kind, l.maxCard]);
    const before = plan(0);
    expect(before.map(([kind]) => kind)).toEqual(["single"]);
    for (let tapped = 1; tapped <= 5; tapped++) expect(plan(tapped)).toEqual(before);
    expect(plan(1, new Map([[1, "attacking"]]))).toEqual(before);
  });

  it("a first card does not fill a large table", () => {
    const lines = battlefieldLines(battlefieldRows(named(1, 100, "Land"), NO_ROLES), { ...space, height: 900 });
    expect(lines.map((l) => l.maxCard)).toEqual([MAX_CARD]);
  });

  it("a battlefield without creatures keeps no empty line for them", () => {
    const lines = battlefieldLines(battlefieldRows(named(12, 100, "Land"), NO_ROLES), space);
    expect(lines.every((l) => l.groups.flat().length > 0)).toBe(true);
  });

  it("many lands and permanents get a line each, lands outermost", () => {
    const rows = battlefieldRows(
      [...someCreatures, ...named(14, 100, "Land"), ...named(10, 200, "Artifact")],
      NO_ROLES,
    );
    const lines = battlefieldLines(rows, space);
    expect(kinds(lines)).toEqual(["front", "back", "back"]);
    expect(ids(lines[1]!.groups.flat())).toEqual(ids(rows.others));
    expect(ids(lines[2]!.groups.flat())).toEqual(ids(rows.lands));
  });

  it("stays at two lines while the back row cards are still comfortably large", () => {
    const rows = battlefieldRows(
      [...someCreatures, ...named(14, 100, "Land"), ...named(10, 200, "Artifact")],
      NO_ROLES,
    );
    expect(kinds(battlefieldLines(rows, { ...space, width: 1900, height: 470 }))).toEqual(["front", "back"]);
  });

  it("a crowd of creatures takes more than one line, in order", () => {
    const crowd = Array.from({ length: 34 }, (_, i) => creature(i, { name: `C${i}` }));
    const rows = battlefieldRows([...crowd, ...named(3, 100, "Land")], NO_ROLES);
    const lines = battlefieldLines(rows, { ...space, height: 500 });
    const front = lines.filter((l) => l.kind === "front");
    expect(front.length).toBeGreaterThan(1);
    expect(ids(front.flatMap((l) => l.groups.flat()))).toEqual(ids(rows.creatures));
  });

  it("tapping lands never moves cards to other lines", () => {
    const split = (tapped: number, size: { width: number; height: number }, lands: CardState[], others: number) => {
      const board = [
        ...Array.from({ length: 8 }, (_, i) => creature(i, { name: `C${i}` })),
        ...lands.map((c, i) => ({ ...c, tapped: i < tapped })),
        ...named(others, 200, "Artifact"),
      ];
      return kinds(battlefieldLines(battlefieldRows(board, NO_ROLES), { ...space, ...size })).join(" ");
    };
    const sizes = [
      { width: 1264, height: 200 },
      { width: 1424, height: 295 },
      { width: 1904, height: 390 },
    ];
    // All different, and piles of equal lands, which tapping splits.
    const different = named(12, 100, "Land");
    const equal = Array.from({ length: 12 }, (_, i) => permanent(100 + i, "Land", { name: `L${i % 4}` }));
    for (const size of sizes) {
      for (const lands of [different, equal]) {
        for (let others = 0; others <= 12; others++) {
          const before = split(0, size, lands, others);
          for (let tapped = 1; tapped <= lands.length; tapped++) {
            expect(split(tapped, size, lands, others)).toBe(before);
          }
        }
      }
    }
  });

  it("piles are never split across lines", () => {
    const crowd = Array.from({ length: 30 }, (_, i) => creature(i, { name: `C${i % 10}` }));
    const lines = battlefieldLines(battlefieldRows(crowd, NO_ROLES), { ...space, width: 500, height: 600 });
    for (const line of lines) expect(line.groups.flat()[0]?.shift ?? null).toBeNull();
  });
});

describe("attackPiles (phase 076)", () => {
  const rows = battlefieldRows([creature(1), creature(2), creature(3), creature(4, { name: "Alone" })], NO_ROLES);

  it("names the attackers of a pile at its top card, that one first", () => {
    expect([...attackPiles(rows, new Set([1, 2, 3, 4]))]).toEqual([[3, [3, 2, 1]]]);
  });

  it("leaves out cards that cannot attack, and piles with only one that can", () => {
    expect([...attackPiles(rows, new Set([1, 3]))]).toEqual([[3, [3, 1]]]);
    expect(attackPiles(rows, new Set([2])).size).toBe(0);
    expect(attackPiles(rows, new Set()).size).toBe(0);
  });
});
