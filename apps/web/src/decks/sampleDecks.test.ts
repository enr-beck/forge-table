import { describe, expect, it } from "vitest";
import {
  currentSampleText,
  deckDisplayName,
  deckId,
  randomSampleDeck,
  sampleDecks,
  toSampleDecks,
} from "./sampleDecks";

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

  it("takes the name from the first comment line, so two files can share a name", () => {
    const decks = toSampleDecks({
      "../decks/b-file.txt": "# Angel Lifegain - Standard\r\n# Source: own list\r\n20 Plains",
      "../decks/a-file.txt": "# Angel Lifegain - Pioneer\n20 Plains",
      "../decks/c-file.txt": "# Source: no name line\n20 Plains",
    });
    expect(decks.map((d) => [d.id, d.name])).toEqual([
      ["a-file", "Angel Lifegain"],
      ["b-file", "Angel Lifegain"],
      ["c-file", "C File"],
    ]);
  });

  it("returns an empty list without files", () => {
    expect(toSampleDecks({})).toEqual([]);
  });
});

describe("randomSampleDeck", () => {
  const decks = toSampleDecks({ "a.txt": "20 Swamp", "b.txt": "20 Forest", "c.txt": "20 Island" });

  it("can pick every deck, from the first to the last", () => {
    const picks = [0, 0.5, 0.999].map((n) => randomSampleDeck(decks, () => n)?.id);
    expect(picks).toEqual(["a", "b", "c"]);
  });

  it("returns undefined without decks", () => {
    expect(randomSampleDeck([])).toBeUndefined();
  });
});

describe("sampleDecks", () => {
  it("bundles the decks folder, including the mono red default", () => {
    const red = sampleDecks.find((d) => d.id === "mono-red-chandra-ramp");
    expect(red?.name).toBe("Mono Red Chandra Ramp");
    expect(red?.text.length).toBeGreaterThan(0);
  });

  it("does not offer the decks in decks/backup", () => {
    const ids = sampleDecks.map((d) => d.id);
    expect(ids).not.toContain("red-aggro");
    expect(ids).not.toContain("green-stompy");
  });
});

describe("currentSampleText", () => {
  const decks = [{ id: "red-chandra", name: "Red Chandra", text: "# Red Chandra - Standard\n# Source: x\n4 Shock\n" }];

  it("gives a sample deck stored under its old name the current text", () => {
    expect(currentSampleText("# Red Aggro - Standard\n# Source: x\n4 Shock\n", decks)).toBe(decks[0]?.text);
  });

  it("keeps the current text and any other deck as they are", () => {
    expect(currentSampleText(decks[0]?.text ?? "", decks)).toBe(decks[0]?.text);
    expect(currentSampleText("# Red Aggro - Standard\n3 Shock\n", decks)).toBe("# Red Aggro - Standard\n3 Shock\n");
  });
});
