import { describe, expect, it } from "vitest";
import type { Precon } from "@forge-table/protocol";
import { colorSymbols, randomPrecon, searchPrecons } from "./precons.ts";

const precon = (name: string, extra: Partial<Precon> = {}): Precon => ({
  id: `quest:${name}`,
  name,
  source: "quest",
  kind: "theme",
  set: null,
  setName: null,
  year: null,
  colors: "",
  formats: [],
  description: null,
  cards: 60,
  commander: false,
  commanders: [],
  ...extra,
});

const list: readonly Precon[] = [
  precon("Elven Empire", {
    source: "commander",
    commanders: ["Lathril, Blade of the Elves"],
    set: "KHC",
    setName: "Kaldheim Commander",
    formats: ["Vintage"],
  }),
  precon("Grave Power", { set: "DKA", setName: "Dark Ascension", formats: ["Modern", "Vintage"] }),
  precon("Rallying Cry", { description: "Allies from all over Zendikar", formats: ["Modern"] }),
  precon("Woodland Elves", { formats: [] }),
];

describe("searchPrecons", () => {
  it("finds a deck by its commander, in English and in the player's language", () => {
    const names = (query: string) =>
      searchPrecons(list, query, "", (c) => c.replace("Blade of the Elves", "Klinge der Elfen")).map((p) => p.name);
    expect(names("lathril")).toEqual(["Elven Empire"]);
    expect(names("klinge der")).toEqual(["Elven Empire"]);
  });

  it("returns everything in Forge's order without a search or format", () => {
    expect(searchPrecons(list, "  ", "").map((p) => p.name)).toEqual(list.map((p) => p.name));
  });

  it("puts names starting with the text before names containing it", () => {
    expect(searchPrecons(list, "elv", "").map((p) => p.name)).toEqual(["Elven Empire", "Woodland Elves"]);
  });

  it("finds by set code, set name and description, ignoring case", () => {
    expect(searchPrecons(list, "dka", "").map((p) => p.name)).toEqual(["Grave Power"]);
    expect(searchPrecons(list, "kaldheim", "").map((p) => p.name)).toEqual(["Elven Empire"]);
    expect(searchPrecons(list, "zendikar", "").map((p) => p.name)).toEqual(["Rallying Cry"]);
  });

  it("keeps only decks Forge finds legal in the format", () => {
    expect(searchPrecons(list, "", "Modern").map((p) => p.name)).toEqual(["Grave Power", "Rallying Cry"]);
    expect(searchPrecons(list, "elv", "Modern")).toEqual([]);
  });
});

describe("randomPrecon", () => {
  it("draws among the decks legal in the format", () => {
    expect(randomPrecon(list, "Modern", () => 0)?.name).toBe("Grave Power");
    expect(randomPrecon(list, "Modern", () => 0.999)?.name).toBe("Rallying Cry");
    expect(randomPrecon(list, "", () => 0.999)?.name).toBe("Woodland Elves");
  });

  it("is null when no deck is legal there", () => {
    expect(randomPrecon(list, "Standard", () => 0)).toBeNull();
  });
});

it("colorSymbols writes Forge's colour letters as mana symbols", () => {
  expect(colorSymbols("UG")).toBe("{U}{G}");
  expect(colorSymbols("")).toBe("");
});
