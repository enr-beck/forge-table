import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Precon } from "@forge-table/protocol";
import { guideKey, loadPreconGuide, type DeckGuideTexts } from "../../decks/preconGuides.ts";
import { markedNames, plainText } from "../../decks/cardMentions.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import de from "../../i18n/preconGuides/de.json";
import en from "../../i18n/preconGuides/en.json";
import { PreconGuide } from "./PreconGuide.tsx";

afterEach(cleanup);

/** The decks Forge does not ship, as the gateway reads them. */
const { decks: extraDecks } = JSON.parse(
  readFileSync("../gateway/src/main/resources/precons.json", "utf8"),
) as { decks: { name: string; set: string; deck: string[] }[] };

const precon = (name: string, commander: boolean): Precon => ({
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
  cards: 100,
  commander,
});

const extra = (name: string, set: string): Precon => ({ ...precon(name, false), source: "extra", set });

describe("PreconGuide", () => {
  it("has the same decks in both languages, every part filled in", () => {
    expect(Object.keys(de)).toEqual(Object.keys(en));
    for (const guide of [...Object.values(de), ...Object.values(en)]) {
      expect(Object.keys(guide)).toEqual(["plan", "cards", "tips"]);
      expect(Object.values(guide).every((text) => text.trim() !== "")).toBe(true);
    }
  });

  it("has well-formed card markup", () => {
    const problems: string[] = [];
    for (const [lang, guides] of Object.entries({ de, en })) {
      for (const [name, guide] of Object.entries(guides)) {
        for (const text of Object.values(guide)) {
          if (/\[\[|\]\]|\|/.test(plainText(text))) problems.push(`${lang} ${name}: broken markup`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("finds a deck without the set and year in Forge's name, so reprints share a guide", async () => {
    expect(guideKey(precon("Breed Lethality [CM2] [2018]", true))).toBe("Breed Lethality");
    expect(guideKey(precon("Breed Lethality [C16] [2016]", true))).toBe("Breed Lethality");
    expect(await loadPreconGuide("en", "Breed Lethality")).toEqual(en["Breed Lethality"]);
    expect(await loadPreconGuide("en", "Unknown")).toBeNull();
    expect(await loadPreconGuide("en", "constructor")).toBeNull();
  });

  it("has a guide for every deck Forge does not ship, naming only cards of that deck", () => {
    const problems: string[] = [];
    for (const { name, set, deck } of extraDecks) {
      const key = guideKey(extra(name, set)) ?? "";
      const cards = deck.join("\n");
      for (const [lang, guides] of Object.entries<Record<string, DeckGuideTexts>>({ de, en })) {
        const guide = guides[key];
        if (!guide) problems.push(`${lang} ${key}: no guide`);
        for (const card of markedNames(Object.values(guide ?? {}).join(" "))) {
          if (!cards.includes(card)) problems.push(`${lang} ${key}: ${card} is not in the deck`);
        }
      }
    }
    expect(problems).toEqual([]);
    // No guide without its deck either, e.g. after a renamed deck.
    expect(Object.keys(en).filter((key) => key.endsWith("]"))).toHaveLength(extraDecks.length);
  });

  it("tells decks of the same name from different sets apart", () => {
    expect(guideKey(extra("Draconic Fury", "GN2"))).toBe("Draconic Fury [GN2]");
    expect(en["Draconic Fury [GN2]"]).not.toEqual(en["Draconic Fury [GN3]"]);
  });

  it("shows plan, key cards and tips in the player's language", async () => {
    render(
      <LocaleProvider value="de">
        <PreconGuide precon={precon("Arm for Battle", true)} />
      </LocaleProvider>,
    );
    expect(await screen.findByText(/^Mach Wyleth mit Ausrüstungen/)).toBeDefined();
    expect(screen.getByText("So spielst du es")).toBeDefined();
    expect(screen.getByText(/Sunforger/)).toBeDefined();
  });

  it("shows the guide of a deck without a commander that Forge does not ship", async () => {
    render(<PreconGuide precon={extra("Draconic Fury", "GN2")} />);
    expect(await screen.findByText(plainText(en["Draconic Fury [GN2]"].plan))).toBeDefined();
  });

  it("shows nothing for one of Forge's decks without a commander", async () => {
    const { container } = render(<PreconGuide precon={precon("Arm for Battle", false)} />);
    await loadPreconGuide("en", "Arm for Battle");
    expect(container.innerHTML).toBe("");
  });
});
