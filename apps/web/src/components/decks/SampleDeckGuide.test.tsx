import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { markedNames, plainText } from "../../decks/cardMentions.ts";
import { parseDeckText } from "../../decks/deckText.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import de from "../../i18n/de.json";
import en from "../../i18n/en.json";
import { isMessageKey } from "../../i18n/index.ts";
import { SampleDeckGuide } from "./SampleDeckGuide.tsx";

afterEach(cleanup);

describe("SampleDeckGuide", () => {
  it("every sample deck has a guide, and every guide a deck", () => {
    const keys = sampleDecks.flatMap((d) => ["plan", "cards", "tips"].map((part) => `samples.guide.${d.id}.${part}`));
    expect(keys.filter((key) => !isMessageKey(key))).toEqual([]);
    expect(
      Object.keys(en)
        .filter((key) => key.startsWith("samples.guide."))
        .sort(),
    ).toEqual(keys.sort());
  });

  it("marks only cards of the deck, with well-formed markup", () => {
    const problems: string[] = [];
    for (const [lang, texts] of Object.entries({ en, de })) {
      for (const d of sampleDecks) {
        const list = parseDeckText(d.text);
        const cards = new Set([...list.commander, ...list.main, ...list.sideboard].map((e) => e.name));
        for (const part of ["plan", "cards", "tips"]) {
          const text = (texts as Record<string, string>)[`samples.guide.${d.id}.${part}`] ?? "";
          if (/\[\[|\]\]|\|/.test(plainText(text))) problems.push(`${lang} ${d.id}.${part}: broken markup`);
          for (const name of markedNames(text)) if (!cards.has(name)) problems.push(`${lang} ${d.id}.${part}: ${name}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("shows plan, key cards and tips in the player's language", () => {
    render(
      <LocaleProvider value="de">
        <SampleDeckGuide id="rakdos-gev-lizards" />
      </LocaleProvider>,
    );
    expect(screen.getByText(/^Ein schnelles Echsendeck/)).toBeDefined();
    expect(screen.getByText("So spielst du es")).toBeDefined();
    expect(screen.getByText(/Fireglass Mentor/)).toBeDefined();
  });

  it("shows nothing for a deck without a guide", () => {
    const { container } = render(<SampleDeckGuide id="unknown" />);
    expect(container.innerHTML).toBe("");
  });
});
