import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { DraftCard } from "@forge-table/protocol";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { initialState } from "../../game/reducer.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { DeckLookupProvider } from "./DeckLookup.tsx";
import { DeckManager } from "./DeckManager.tsx";

afterEach(cleanup);

const card = (name: string, rarity: string): DraftCard => ({
  name,
  manaCost: "{R}",
  typeLine: "Instant",
  text: "",
  power: null,
  toughness: null,
  loyalty: null,
  rarity,
  colors: "R",
  setCode: "TST",
  imageKey: name.toLowerCase(),
});
const editor = {
  ...initialState.deckEditor,
  known: { shock: card("Shock", "C"), fury: card("Fury", "M") },
};

describe("DeckArtDialog", () => {
  it("chooses the picture of an own deck from its cards and goes back to the automatic one", () => {
    let decks: readonly SavedDeck[] = [];
    function Manager() {
      const [saved, setSaved] = useState<readonly SavedDeck[]>([
        { id: "d1", name: "Burn", text: "4 Shock\n4 Fury", format: null, updatedAt: 7 },
      ]);
      decks = saved;
      return (
        <DeckManager
          decks={saved}
          editor={editor}
          connected={false}
          onDecks={setSaved}
          onSend={() => undefined}
          onClose={() => undefined}
        />
      );
    }
    render(
      <LocaleProvider value="en">
        <DeckLookupProvider editor={editor} connected={false} send={() => undefined}>
          <Manager />
        </DeckLookupProvider>
      </LocaleProvider>,
    );
    const choose = () => screen.getByRole("button", { name: "Choose another picture" });
    const shown = () => choose().querySelector("img")?.getAttribute("src");
    expect(shown()).toContain("fury");
    fireEvent.click(choose());
    fireEvent.click(screen.getByRole("button", { name: "Shock" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(shown()).toContain("shock");
    expect(decks[0]).toMatchObject({ art: "Shock", updatedAt: 7 });
    fireEvent.click(choose());
    fireEvent.click(screen.getByRole("button", { name: "Automatic" }));
    expect(shown()).toContain("fury");
    expect(decks[0]).not.toHaveProperty("art");
  });
});
