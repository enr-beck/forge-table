import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import de from "../i18n/de.json";
import en from "../i18n/en.json";
import { t } from "../i18n/index.ts";
import { CardNamesProvider } from "../components/CardNames.tsx";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { cardParams } from "./steps.ts";
import { TutorialCoach } from "./TutorialCoach.tsx";

afterEach(cleanup);

const load = () => Promise.resolve(new Map([["Hill Giant", "Hügelriese"]]));

it("names the cards as the table does: English, or German with the setting", async () => {
  const coach = (language: "de" | "en") => (
    <CardNamesProvider language={language} load={load}>
      <TutorialCoach
        game={{ ...fixtureState, turn: 1 }}
        prompt={null}
        buttons={null}
        selection={null}
        onClose={vi.fn()}
      />
    </CardNamesProvider>
  );
  for (const [language, name] of [
    ["en", "Hill Giant"],
    ["de", "Hügelriese"],
  ] as const) {
    const { container } = renderIn(coach(language));
    // The third stop of the tour, the battlefield, names the creature already there.
    for (let i = 0; i < 2; i++) fireEvent.click(container.querySelector(".tutorial-note__buttons .button--primary")!);
    expect(await screen.findByText(new RegExp(name))).toBeTruthy();
    cleanup();
  }
});

it("leaves no placeholder open and no card name fixed in the texts", () => {
  const params = { you: 20, opponent: 5, n: 1, total: 6, ...cardParams((name) => name) };
  for (const [locale, texts] of [
    ["de", de],
    ["en", en],
  ] as const) {
    for (const key of Object.keys(texts).filter((k) => k.startsWith("tutorial.")) as (keyof typeof en)[]) {
      expect(texts[key]).not.toMatch(/Mountain|Goblin|Giant|Brigand/);
      expect(t(locale, key, params)).not.toMatch(/\{\w{2,}\}/);
    }
  }
});
