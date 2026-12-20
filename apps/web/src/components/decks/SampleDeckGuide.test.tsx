import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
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

  it("shows plan, key cards and tips in the player's language", () => {
    render(
      <LocaleProvider value="de">
        <SampleDeckGuide id="rakdos-lizards" />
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
