import { describe, expect, it } from "vitest";
import { abilityWords } from "./abilityWords.ts";
import en from "../i18n/en.json";
import de from "../i18n/de.json";

describe("ability words in a card's text", () => {
  it("finds an ability word at the start of a paragraph, followed by a dash", () => {
    expect(
      abilityWords("Landfall — Whenever a land you control enters, put a +1/+1 counter on this creature."),
    ).toEqual([{ title: "Landfall", id: "landfall" }]);
  });

  it("finds several, each once, also after Forge's paragraph breaks and with a number", () => {
    const text =
      "Flying\r\n\r\nDescend 4 — This gets +1/+1.\r\n\r\nThreshold — It has trample.\r\n\r\nThreshold — And more.";
    expect(abilityWords(text).map((w) => w.id)).toEqual(["descend4", "threshold"]);
  });

  it("ignores unknown words, keywords with a cost and words in the middle of a sentence", () => {
    expect(abilityWords("Ward—Pay 3 life.\r\n\r\nChoose one — Draw a card; or gain 3 life.")).toEqual([]);
    expect(abilityWords("This creature has landfall — no.")).toEqual([]);
    expect(abilityWords(null)).toEqual([]);
  });

  it("every ability word has its explanation in both languages", () => {
    const keys = (o: object) => Object.keys(o).filter((k) => k.startsWith("abilityWord."));
    expect(keys(en).length).toBeGreaterThan(50);
    expect(keys(de)).toEqual(keys(en));
  });
});
