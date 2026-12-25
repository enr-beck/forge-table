import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { DeckManager } from "./DeckManager.tsx";
import { initialState, reducer, type DeckEditorState } from "../../game/reducer.ts";
import { fixture } from "../../test/fixtures.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { legalityKey } from "../../decks/deckLegality.ts";
import { renderIn } from "../../test/render.tsx";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { resetFavouritesForTests } from "../../decks/favourites.ts";

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetFavouritesForTests();
});

const burn: SavedDeck = {
  id: "d1",
  name: "Burn",
  text: "4 Lightning Bolt\n56 Mountain",
  format: "Pioneer",
  updatedAt: 2,
};
const lotus: SavedDeck = { id: "d2", name: "Lotus", text: "1 Black Lotus\n59 Island", format: null, updatedAt: 1 };

function renderManager(editor: DeckEditorState, connected = true) {
  const sent: ClientMessage[] = [];
  renderIn(
    <DeckManager
      decks={[burn, lotus]}
      editor={editor}
      connected={connected}
      onDecks={() => {}}
      onSend={(m) => sent.push(m)}
      onClose={() => {}}
    />,
  );
  return sent;
}

const answered: DeckEditorState = {
  ...initialState.deckEditor,
  formats: ["Pioneer", "Modern", "Legacy", "Vintage"],
  legality: {
    [legalityKey(burn)]: {
      formats: ["Modern", "Legacy", "Vintage"],
      colors: "R",
      unknownCards: [],
      problems: [],
      formatProblems: [
        { format: "Standard", problem: "The following cards are not legal:\n\nLightning Bolt" },
        { format: "Pioneer", problem: "The following cards are not legal:\n\nLightning Bolt\nMountain" },
      ],
      analysis: null,
      bracket: null,
    },
    [legalityKey(lotus)]: {
      formats: ["Vintage"],
      colors: "",
      unknownCards: [],
      problems: [],
      formatProblems: [{ format: "Legacy", problem: "Banned:\nBlack Lotus" }],
      analysis: null,
      bracket: null,
    },
  },
};

describe("DeckManager", () => {
  it("puts a deck marked with the star first, and the star stays after a new render", () => {
    renderManager(answered);
    const names = () =>
      [...document.querySelectorAll(".decks__item-info > .precons__name > strong")].map((s) => s.textContent);
    expect(names()).toEqual(["Burn", "Lotus"]);
    fireEvent.click(screen.getByRole("button", { name: "Mark Lotus as a favourite" }));
    expect(names()).toEqual(["Lotus", "Burn"]);
    cleanup();
    renderManager(answered);
    expect(screen.getByRole("button", { name: "Unmark Lotus as a favourite" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("asks Forge for the formats of all decks in one message", () => {
    const sent = renderManager(initialState.deckEditor);
    expect(sent).toEqual([
      { type: "getDeckFormats" },
      {
        type: "checkDeckFormats",
        decks: [
          { id: legalityKey(burn), deck: burn.text },
          { id: legalityKey(lotus), deck: lotus.text },
        ],
      },
    ]);
  });

  it("shows the legal formats as chips and filters by one", () => {
    const sent = renderManager(answered);
    expect(sent).toEqual([]);
    expect(screen.getAllByText("Vintage")).not.toHaveLength(0);
    expect(screen.getByText("not Pioneer")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Format" }), { target: { value: "Modern" } });
    expect(screen.getByText("Burn")).toBeTruthy();
    expect(screen.queryByText("Lotus")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Format" }), { target: { value: "Pioneer" } });
    expect(screen.getByText("No saved deck is legal in Pioneer.")).toBeTruthy();
  });

  it("shows Forge's colours and filters by them", () => {
    renderManager(answered);
    expect(screen.getByText("colourless")).toBeTruthy();
    const exact = screen.getByRole<HTMLInputElement>("checkbox", { name: "Exactly these colours" });
    expect(exact.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "R" }));
    expect(screen.getByText("Burn")).toBeTruthy();
    expect(screen.queryByText("Lotus")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "G" }));
    expect(screen.getByText("No saved deck matches the filter.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "G" }));
    fireEvent.click(screen.getByRole("button", { name: "R" }));
    fireEvent.click(screen.getByRole("button", { name: "C" }));
    expect(screen.getByText("Lotus")).toBeTruthy();
    expect(screen.queryByText("Burn")).toBeNull();
  });

  it("says why a deck is not legal in the other formats, its own format first", () => {
    renderManager(answered);
    const burnRow = screen.getByText("Burn").closest("li")!;
    const why = within(burnRow).getByText("Why not in the other formats?").closest("details")!;
    const items = within(why)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(items).toEqual([
      "Pioneer: The following cards are not legal: Lightning Bolt, Mountain",
      "Standard: The following cards are not legal: Lightning Bolt",
    ]);
  });

  it("copies a sample deck from the list with its colours and formats", () => {
    const sent = renderManager(answered);
    fireEvent.click(screen.getByRole("button", { name: "Copy a sample deck…" }));
    const dialog = screen.getByRole("dialog", { name: "Sample decks" });
    const asked = sent.find((m) => m.type === "checkDeckFormats");
    expect(asked?.type === "checkDeckFormats" && asked.decks.every((d) => d.id.startsWith("sample:"))).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: /^Aggro/ }));
    expect(within(dialog).getAllByRole("button", { name: "Copy to my decks" }).length).toBeGreaterThan(0);
  });

  it("has no filter without a connection", () => {
    const sent = renderManager(answered, false);
    expect(sent).toEqual([]);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Format" }).disabled).toBe(true);
    expect(screen.getByText("Lotus")).toBeTruthy();
    expect(screen.queryByText("not Pioneer")).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "R" }).disabled).toBe(true);
  });
});

describe("DeckManager: Forge's precons", () => {
  it("copies a precon into my decks", () => {
    const sent: ClientMessage[] = [];
    let saved: readonly SavedDeck[] = [burn];
    const precons = fixture("precons").decks;
    const grave = precons[0]!;
    const manager = (editor: DeckEditorState) => (
      <LocaleProvider value="en">
        <DeckManager
          decks={saved}
          editor={editor}
          connected
          onDecks={(change) => (saved = change(saved))}
          onSend={(m) => sent.push(m)}
          onClose={() => {}}
        />
      </LocaleProvider>
    );
    const view = render(manager({ ...answered, precons: null }));
    fireEvent.click(screen.getByRole("button", { name: "Copy a preconstructed deck…" }));
    expect(sent.filter((m) => m.type === "getPrecons")).toHaveLength(1);
    expect(screen.getByText("Loading the preconstructed decks …")).toBeTruthy();
    view.rerender(manager({ ...answered, precons }));
    expect(screen.getByText("Decks: 3")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "U" }));
    expect(screen.getByText("Decks: 2")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "U" }));
    fireEvent.click(screen.getByRole("button", { name: /^Intro and Clash Packs/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Grave Power/ }));
    fireEvent.click(screen.getByRole("button", { name: "Copy to my decks" }));
    expect(sent.at(-1)).toEqual({ type: "getPreconDeck", id: grave.id });
    expect(saved).toHaveLength(1);
    view.rerender(manager({ ...answered, precons, preconTexts: { [grave.id]: "14 Forest\n10 Island" } }));
    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({ name: "Grave Power", text: "14 Forest\n10 Island" });
  });
});

describe("reducer: precons", () => {
  it("keeps the list and every fetched text", () => {
    const listed = reducer(initialState, { type: "server", message: fixture("precons") });
    expect(listed.deckEditor.precons).toHaveLength(3);
    const fetched = reducer(listed, { type: "server", message: fixture("preconDeck") });
    expect(fetched.deckEditor.preconTexts["quest:Grave Power"]).toContain("Forest");
    const unknown = reducer(fetched, { type: "server", message: { type: "preconDeck", id: "quest:x", deck: null } });
    expect(unknown.deckEditor.preconTexts).toMatchObject({ "quest:x": null });
  });
});

describe("reducer: deckLegality", () => {
  it("remembers the formats per deck key and keeps earlier answers", () => {
    const first = reducer(initialState, { type: "server", message: fixture("deckLegality") });
    expect(Object.keys(first.deckEditor.legality)).toEqual(["deck-1", "deck-2"]);
    expect(first.deckEditor.legality["deck-1"]).toMatchObject({
      formats: ["Modern", "Legacy", "Vintage"],
      colors: "R",
    });
    expect(first.deckEditor.legality["deck-2"]).toMatchObject({ formats: [], unknownCards: ["Lightnig Bolt"] });
    const second = reducer(first, {
      type: "server",
      message: {
        type: "deckLegality",
        decks: [
          {
            id: "deck-3",
            formats: ["Pauper"],
            colors: "W",
            unknownCards: [],
            problems: [],
            formatProblems: [],
            analysis: null,
            bracket: null,
          },
        ],
      },
    });
    expect(Object.keys(second.deckEditor.legality)).toEqual(["deck-1", "deck-2", "deck-3"]);
  });
});
