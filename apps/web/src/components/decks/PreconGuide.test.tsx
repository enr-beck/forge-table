import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Precon } from "@forge-table/protocol";
import { guideKey, loadPreconGuide } from "../../decks/preconGuides.ts";
import { plainText } from "../../decks/cardMentions.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import de from "../../i18n/preconGuides/de.json";
import en from "../../i18n/preconGuides/en.json";
import { PreconGuide } from "./PreconGuide.tsx";

afterEach(cleanup);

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
    expect(guideKey("Breed Lethality [CM2] [2018]")).toBe("Breed Lethality");
    expect(await loadPreconGuide("en", "Breed Lethality [C16] [2016]")).toEqual(en["Breed Lethality"]);
    expect(await loadPreconGuide("en", "Unknown [XXX] [2000]")).toBeNull();
    expect(await loadPreconGuide("en", "constructor")).toBeNull();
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

  it("shows nothing for a deck without a commander", async () => {
    const { container } = render(<PreconGuide precon={precon("Arm for Battle", false)} />);
    await loadPreconGuide("en", "Arm for Battle");
    expect(container.innerHTML).toBe("");
  });
});
