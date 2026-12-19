import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { DeckManager } from "./DeckManager.tsx";
import { initialState, reducer, type DeckEditorState } from "../../game/reducer.ts";
import { fixture } from "../../test/fixtures.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { legalityKey } from "../../decks/deckLegality.ts";
import { renderIn } from "../../test/render.tsx";

afterEach(cleanup);

const burn: SavedDeck = { id: "d1", name: "Burn", text: "4 Lightning Bolt\n56 Mountain", format: "Pioneer", updatedAt: 2 };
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
  legality: { [legalityKey(burn)]: ["Modern", "Legacy", "Vintage"], [legalityKey(lotus)]: ["Vintage"] },
};

describe("DeckManager", () => {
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

  it("has no filter without a connection", () => {
    const sent = renderManager(answered, false);
    expect(sent).toEqual([]);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Format" }).disabled).toBe(true);
    expect(screen.getByText("Lotus")).toBeTruthy();
    expect(screen.queryByText("not Pioneer")).toBeNull();
  });
});

describe("reducer: deckLegality", () => {
  it("remembers the formats per deck key and keeps earlier answers", () => {
    const first = reducer(initialState, { type: "server", message: fixture("deckLegality") });
    expect(first.deckEditor.legality).toEqual({ "deck-1": ["Modern", "Legacy", "Vintage"], "deck-2": [] });
    const second = reducer(first, {
      type: "server",
      message: { type: "deckLegality", decks: [{ id: "deck-3", formats: ["Pauper"] }] },
    });
    expect(Object.keys(second.deckEditor.legality)).toEqual(["deck-1", "deck-2", "deck-3"]);
  });
});
