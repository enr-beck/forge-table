import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { DeckEditor, CHECK_DELAY_MS, SEARCH_DELAY_MS } from "./DeckEditor.tsx";
import { initialState, reducer, type DeckEditorState } from "../../game/reducer.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { legalityKey } from "../../decks/deckLegality.ts";
import { renderIn } from "../../test/render.tsx";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { fixture } from "../../test/fixtures.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const deck: SavedDeck = { id: "d1", name: "Burn", text: "4 Lightning Bolt\n", format: "Modern", updatedAt: 1 };

function renderEditor(editor: DeckEditorState, current: SavedDeck = deck) {
  const sent: ClientMessage[] = [];
  const onChange = vi.fn();
  const view = renderIn(
    <DeckEditor
      deck={current}
      editor={editor}
      connected
      onChange={onChange}
      onSend={(m) => sent.push(m)}
      onBack={() => {}}
    />,
  );
  return { sent, onChange, view };
}

describe("DeckEditor", () => {
  it("asks for the formats, checks the deck and searches after a pause in typing", () => {
    vi.useFakeTimers();
    const { sent } = renderEditor(initialState.deckEditor);
    // The deck list is checked against every format at once (phase 038), the chosen format after a pause.
    expect(sent).toHaveLength(2);
    expect(sent).toContainEqual({ type: "getDeckFormats" });
    expect(sent).toContainEqual({
      type: "checkDeckFormats",
      decks: [{ id: legalityKey({ id: "typed:editor:" + deck.id, text: deck.text }), deck: deck.text }],
    });
    act(() => void vi.advanceTimersByTime(CHECK_DELAY_MS));
    expect(sent.at(-1)).toEqual({ type: "checkDeck", checkId: 1, deck: "4 Lightning Bolt\n", format: "Modern" });

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "gr" } });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "griz" } });
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    const searches = sent.filter((m) => m.type === "searchCards");
    expect(searches).toEqual([{ type: "searchCards", searchId: 2, query: "griz", colors: "", format: "Modern" }]);
  });

  it("shows Forge's results and adds a card to the main deck or the sideboard", () => {
    vi.useFakeTimers();
    let editor = initialState.deckEditor;
    const { sent, onChange, view } = renderEditor(editor);
    act(() => void vi.advanceTimersByTime(CHECK_DELAY_MS));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "bear" } });
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    const search = sent.find((m) => m.type === "searchCards");
    if (search?.type !== "searchCards") throw new Error("no search sent");
    const answer = { ...fixture("cardSearch"), searchId: search.searchId };
    editor = reducer({ ...initialState, deckEditor: editor }, { type: "server", message: answer }).deckEditor;
    view.rerender(
      <LocaleProvider value="en">
        <DeckEditor deck={deck} editor={editor} connected onChange={onChange} onSend={() => {}} onBack={() => {}} />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add Grizzly Bears to the main deck" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ text: "4 Lightning Bolt\n1 Grizzly Bears\n" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Grizzly Bears to the sideboard" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: "4 Lightning Bolt\n\nSideboard\n1 Grizzly Bears\n" }),
    );
    expect(screen.getByText("More cards match – type more to narrow the search.")).toBeTruthy();
  });

  it("ignores answers to older searches", () => {
    const editor: DeckEditorState = { ...initialState.deckEditor, search: { ...fixture("cardSearch"), searchId: 99 } };
    renderEditor(editor);
    expect(screen.queryByRole("button", { name: "Add Grizzly Bears to the main deck" })).toBeNull();
  });

  it("shows Forge's verdict for the format", () => {
    vi.useFakeTimers();
    const { sent, onChange, view } = renderEditor(initialState.deckEditor);
    act(() => void vi.advanceTimersByTime(CHECK_DELAY_MS));
    const check = sent.find((m) => m.type === "checkDeck");
    if (check?.type !== "checkDeck") throw new Error("no check sent");
    const editor: DeckEditorState = {
      ...initialState.deckEditor,
      check: {
        checkId: check.checkId,
        format: "Modern",
        legal: false,
        mainCount: 4,
        sideboardCount: 0,
        unknownCards: ["Lightnig Bolt"],
        problems: ["The deck should have at least 60 cards"],
      },
    };
    view.rerender(
      <LocaleProvider value="en">
        <DeckEditor deck={deck} editor={editor} connected onChange={onChange} onSend={() => {}} onBack={() => {}} />
      </LocaleProvider>,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Not legal in Modern");
    expect(status.textContent).toContain("Unknown cards: Lightnig Bolt");
    expect(status.textContent).toContain("The deck should have at least 60 cards");
  });

  it("changes counts in the list view", () => {
    const { onChange } = renderEditor(initialState.deckEditor);
    fireEvent.click(screen.getByRole("button", { name: "One Lightning Bolt less" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ text: "3 Lightning Bolt\n" }));
    fireEvent.click(screen.getByRole("button", { name: "Move one Lightning Bolt to the sideboard" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: "3 Lightning Bolt\n\nSideboard\n1 Lightning Bolt\n" }),
    );
  });

  it("saves the player's notes with the deck (phase 044)", () => {
    const { onChange } = renderEditor(initialState.deckEditor, { ...deck, notes: "Aim for" });
    const notes = screen.getByLabelText("Notes");
    expect((notes as HTMLTextAreaElement).value).toBe("Aim for");
    fireEvent.change(notes, { target: { value: "Aim for the face." } });
    expect(onChange).toHaveBeenLastCalledWith({ ...deck, notes: "Aim for the face." });
  });

  it("moves a card into the Commander section (phase 039)", () => {
    const { onChange } = renderEditor(initialState.deckEditor, { ...deck, text: "99 Mountain\n1 Krenko, Mob Boss\n" });
    expect(screen.getByText("No commander, so this deck is for Constructed only. →C moves a card from the main deck here.")).toBeDefined();
    // No Signature Spell section and no →S before the deck has a commander (phase 043).
    expect(screen.queryByRole("button", { name: "Make Krenko, Mob Boss the signature spell" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Make Krenko, Mob Boss the commander" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: "99 Mountain\n\nCommander\n1 Krenko, Mob Boss\n" }),
    );
  });

  it("moves a card into the Signature Spell section once the deck has a commander (phase 043)", () => {
    const { onChange } = renderEditor(initialState.deckEditor, {
      ...deck,
      text: "57 Mountain\n1 Lightning Bolt\n\nCommander\n1 Chandra, Torch of Defiance\n",
    });
    expect(screen.getByText("Signature spell (0)")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Make Lightning Bolt the signature spell" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: "57 Mountain\n\nCommander\n1 Chandra, Torch of Defiance\n\nSignature Spell\n1 Lightning Bolt\n",
      }),
    );
  });
});
