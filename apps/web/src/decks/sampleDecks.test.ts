import { describe, expect, it } from "vitest";
import { deckDisplayName, deckId, sampleDecks, toSampleDecks } from "./sampleDecks";

describe("deckId", () => {
  it("strips folder and .txt", () => {
    expect(deckId("../../../../decks/red-aggro.txt")).toBe("red-aggro");
    expect(deckId("green-stompy.TXT")).toBe("green-stompy");
  });
});

describe("deckDisplayName", () => {
  it("turns dashes and underscores into capitalised words", () => {
    expect(deckDisplayName("red-aggro")).toBe("Red Aggro");
    expect(deckDisplayName("blue_white-control")).toBe("Blue White Control");
    expect(deckDisplayName("mono--black")).toBe("Mono Black");
  });

  it("keeps the rest of each word as written", () => {
    expect(deckDisplayName("ur-tempo")).toBe("Ur Tempo");
    expect(deckDisplayName("RDW")).toBe("RDW");
  });
});

describe("toSampleDecks", () => {
  it("sorts by display name and keeps the text", () => {
    const decks = toSampleDecks({
      "../decks/zombie-horde.txt": "20 Swamp",
      "../decks/green-stompy.txt": "20 Forest",
      "../decks/blue-tempo.txt": "20 Island",
    });
    expect(decks.map((d) => d.name)).toEqual(["Blue Tempo", "Green Stompy", "Zombie Horde"]);
    expect(decks[1]).toEqual({ id: "green-stompy", name: "Green Stompy", text: "20 Forest" });
  });

  it("returns an empty list without files", () => {
    expect(toSampleDecks({})).toEqual([]);
  });
});

describe("sampleDecks", () => {
  it("bundles the decks folder, including the red aggro default", () => {
    const red = sampleDecks.find((d) => d.id === "red-aggro");
    expect(red?.name).toBe("Red Aggro");
    expect(red?.text.length).toBeGreaterThan(0);
  });
});
