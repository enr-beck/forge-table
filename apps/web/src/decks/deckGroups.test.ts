import { describe, expect, it } from "vitest";
import type { Precon } from "@forge-table/protocol";
import { groupPrecons } from "./deckGroups.ts";

const precon = (name: string, kind: Precon["kind"], year: number | null): Precon => ({
  id: name,
  name,
  source: "quest",
  kind,
  set: null,
  setName: null,
  year,
  colors: "",
  formats: [],
  description: null,
  cards: 60,
  commander: kind === "commander",
  commanders: [],
});

describe("groupPrecons", () => {
  it("groups by kind in a fixed order, the newest deck first", () => {
    const all = [precon("A", "theme", 2001), precon("B", "duel", 2010), precon("C", "theme", 2005)];
    const groups = groupPrecons(all, all);
    expect(groups.map((g) => [g.key, g.decks.map((d) => d.name)])).toEqual([
      ["kind:duel", ["B"]],
      ["kind:theme", ["C", "A"]],
    ]);
  });

  it("groups by year when the list has only one kind, and stays with kinds when only the search leaves one", () => {
    const commander = [precon("A", "commander", 2011), precon("B", "commander", 2026), precon("C", "commander", null)];
    expect(groupPrecons(commander, commander).map((g) => g.year)).toEqual([2026, 2011, null]);
    const mixed = [...commander, precon("D", "duel", 2010)];
    expect(groupPrecons(mixed, commander).map((g) => g.key)).toEqual(["kind:commander"]);
  });
});
