import { afterEach, describe, expect, it } from "vitest";
import { DECKS_KEY, loadDecks, newDeck, removeDeck, saveDecks, upsertDeck } from "./deckStore.ts";

afterEach(() => localStorage.clear());

describe("deck store", () => {
  it("saves and loads decks, newest change first", () => {
    const a = newDeck("Burn", "4 Lightning Bolt", "Modern", 1000);
    const b = newDeck("Elves", "4 Llanowar Elves", null, 2000);
    saveDecks([a, b]);
    expect(loadDecks().map((d) => d.name)).toEqual(["Elves", "Burn"]);
    expect(a.id).not.toBe(b.id);
  });

  it("replaces a deck with the same id and removes one", () => {
    const a = newDeck("Burn", "", null, 1000);
    const changed = { ...a, name: "Big burn", updatedAt: 3000 };
    const decks = upsertDeck([a, newDeck("Elves", "", null, 2000)], changed);
    expect(decks.map((d) => d.name)).toEqual(["Big burn", "Elves"]);
    expect(removeDeck(decks, a.id).map((d) => d.name)).toEqual(["Elves"]);
  });

  it("keeps the notes, and loads decks saved without any", () => {
    saveDecks([{ ...newDeck("Burn", "", null, 2000), notes: "Aim for the face." }, newDeck("Elves", "", null, 1000)]);
    expect(loadDecks().map((d) => d.notes)).toEqual(["Aim for the face.", undefined]);
  });

  it("survives broken storage", () => {
    localStorage.setItem(DECKS_KEY, "not json");
    expect(loadDecks()).toEqual([]);
    localStorage.setItem(DECKS_KEY, JSON.stringify([{ id: "x" }, newDeck("Ok", "", null, 1)]));
    expect(loadDecks().map((d) => d.name)).toEqual(["Ok"]);
  });
});
