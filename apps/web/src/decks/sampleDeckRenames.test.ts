import { afterEach, describe, expect, it } from "vitest";
import { DECK_STATS_KEY, loadGames } from "./deckStats.ts";
import { FAVOURITES_KEY, loadFavourites, resetFavouritesForTests } from "./favourites.ts";
import { currentDeckKey, RENAMED_SAMPLE_DECKS } from "./sampleDeckRenames.ts";
import { sampleDecks } from "./sampleDecks.ts";

afterEach(() => {
  localStorage.clear();
  resetFavouritesForTests();
});

describe("renamed sample decks", () => {
  it("points every old id to a deck that exists, and no old id is still a file", () => {
    const ids = new Set(sampleDecks.map((d) => d.id));
    for (const [old, renamed] of Object.entries(RENAMED_SAMPLE_DECKS)) {
      expect(ids, `decks/${renamed}.txt`).toContain(renamed);
      expect(ids, `decks/${old}.txt`).not.toContain(old);
    }
  });

  it("renames only sample keys of renamed decks", () => {
    expect(currentDeckKey("sample:gruul-stompy")).toBe("sample:gruul-ouroboroid-stompy");
    expect(currentDeckKey("sample:temur-omniscience")).toBe("sample:temur-omniscience");
    expect(currentDeckKey("saved:gruul-stompy")).toBe("saved:gruul-stompy");
    expect(currentDeckKey("sample:constructor")).toBe("sample:constructor");
  });

  it("keeps favourites and games of a renamed deck", () => {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(["sample:mono-red-ramp", "saved:abc"]));
    expect([...loadFavourites()]).toEqual(["sample:mono-red-chandra-ramp", "saved:abc"]);

    const game = { id: "g1", deck: "sample:rakdos-lizards", against: "ai", result: "won", at: 1 };
    localStorage.setItem(DECK_STATS_KEY, JSON.stringify([game]));
    expect(loadGames()).toEqual([{ ...game, deck: "sample:rakdos-gev-lizards" }]);
  });
});
