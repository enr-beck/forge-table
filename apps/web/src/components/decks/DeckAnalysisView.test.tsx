import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { fixture } from "../../test/fixtures.ts";
import { renderIn } from "../../test/render.tsx";
import { bracketSections } from "../../decks/deckBracket.ts";
import { DeckAnalysisView } from "./DeckAnalysisView.tsx";

afterEach(cleanup);

const [burn, unreadable] = fixture("deckLegality").decks;

describe("DeckAnalysisView", () => {
  it("shows Forge's curve, colours, uncastable cards and bracket", () => {
    renderIn(<DeckAnalysisView facts={burn} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
    expect(screen.getByLabelText("Mana value 1: 12 permanents, 12 instants and sorceries").textContent).toContain("24");
    expect(screen.getByLabelText(/^Mana value 8\+/)).toBeTruthy();
    // Only colours the deck has something of: the heading row and red.
    expect(screen.getAllByRole("row").map((r) => r.textContent)).toEqual([
      "ColourSymbols in costsLands for it",
      "R4420",
    ]);
    expect(screen.getByText(/colours: Grizzly Bears$/)).toBeTruthy();
    expect(screen.getByText("At least bracket 3")).toBeTruthy();
    expect(screen.getByText("Rhystic Study")).toBeTruthy();
  });

  it("says so when there is nothing to calculate, and waits for the first answer", () => {
    renderIn(<DeckAnalysisView facts={unreadable} />);
    expect(screen.getByText(/^Nothing to calculate yet/)).toBeTruthy();
    cleanup();
    renderIn(<DeckAnalysisView facts={undefined} />);
    expect(screen.queryByText(/^Nothing to calculate yet/)).toBeNull();
  });
});

describe("bracketSections", () => {
  it("splits Forge's text and leaves out sections without a finding", () => {
    const text =
      "Minimum Commander Bracket: 3\n\nGame Changers\n  Gamble\n  1 to 3 Game Changers.\n\nExtra Turns\n  None\n\n2-card Combos\n  None\n";
    expect(bracketSections(text)).toEqual([{ title: "Game Changers", entries: ["Gamble", "1 to 3 Game Changers."] }]);
  });
});
