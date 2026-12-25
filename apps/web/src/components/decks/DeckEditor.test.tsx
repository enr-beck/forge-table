import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { DeckEditor, CARD_SCALE_SAVE_MS, CHECK_DELAY_MS, SEARCH_DELAY_MS } from "./DeckEditor.tsx";
import { initialState, reducer, type DeckEditorState } from "../../game/reducer.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { legalityKey } from "../../decks/deckLegality.ts";
import { renderIn } from "../../test/render.tsx";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { fixture } from "../../test/fixtures.ts";
import {
  DECK_CARD_SIZE_KEY,
  DECK_EDITOR_SPLIT_KEY,
  DECK_FILTERS_KEY,
  SPLIT_DEFAULT,
} from "../../decks/deckEditorView.ts";

afterEach(() => {
  cleanup();
  localStorage.clear();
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
    expect(sent.at(-1)).toEqual({ type: "checkDeck", checkId: 2, deck: "4 Lightning Bolt\n", format: "Modern" });

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "gr" } });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "griz" } });
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    const searches = sent.filter((m) => m.type === "searchCards");
    // The first search is the one for the format alone (phase 070).
    expect(searches).toEqual([
      expect.objectContaining({ query: "", format: "Modern" }),
      expect.objectContaining({ query: "griz", colors: "", format: "Modern" }),
    ]);
  });

  it("does not search without a text, a colour or a format", () => {
    vi.useFakeTimers();
    const { sent } = renderEditor(initialState.deckEditor, { ...deck, format: null });
    act(() => void vi.advanceTimersByTime(CHECK_DELAY_MS));
    expect(sent.filter((m) => m.type === "searchCards")).toEqual([]);
  });

  it("shows the deck as cards in columns by mana value, a click takes one copy out (phase 070)", () => {
    const [bear] = fixture("cardSearch").cards;
    if (!bear) throw new Error("no card in the fixture");
    const known = { "grizzly bears": bear };
    const text = "4 Grizzly Bears\n\nSideboard\n1 Grizzly Bears\n";
    const { onChange } = renderEditor({ ...initialState.deckEditor, known }, { ...deck, text });
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Mana 2 (4)",
      "Sideboard (1)",
    ]);
    fireEvent.click(screen.getAllByRole("button", { name: "Grizzly Bears" })[0]!);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: "3 Grizzly Bears\n\nSideboard\n1 Grizzly Bears\n" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Move one Grizzly Bears to the sideboard" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: "3 Grizzly Bears\n\nSideboard\n2 Grizzly Bears\n" }),
    );
  });

  it("shows Forge's results and adds a card to the main deck or the sideboard", () => {
    vi.useFakeTimers();
    let editor = initialState.deckEditor;
    const { sent, onChange, view } = renderEditor(editor);
    act(() => void vi.advanceTimersByTime(CHECK_DELAY_MS));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "bear" } });
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    const search = sent.filter((m) => m.type === "searchCards").at(-1);
    if (search?.type !== "searchCards") throw new Error("no search sent");
    const answer = { ...fixture("cardSearch"), searchId: search.searchId, total: 45 };
    editor = reducer({ ...initialState, deckEditor: editor }, { type: "server", message: answer }).deckEditor;
    view.rerender(
      <LocaleProvider value="en">
        <DeckEditor
          deck={deck}
          editor={editor}
          connected
          onChange={onChange}
          onSend={(m) => sent.push(m)}
          onBack={() => {}}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add Grizzly Bears to the main deck" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ text: "4 Lightning Bolt\n1 Grizzly Bears\n" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Grizzly Bears to the sideboard" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: "4 Lightning Bolt\n\nSideboard\n1 Grizzly Bears\n" }),
    );
    // A page of whole rows of at least 20 cards (one column without a layout here). Forge counts all 45 matches: three
    // pages of 20, named before they are loaded.
    expect(search).toMatchObject({ offset: 0, limit: 20 });
    expect(screen.getByText("Page 1 of 3 · 1–20 of 45")).toBeTruthy();
    // The page in view holds two of its 20 (as after making the cards smaller, owner): the rest of it is asked for
    // at once, without turning a page.
    expect(sent.at(-1)).toMatchObject({
      type: "searchCards",
      searchId: search.searchId,
      query: "bear",
      offset: answer.cards.length,
      limit: 20 - answer.cards.length,
    });
    const searches = () => sent.filter((m) => m.type === "searchCards").length;
    const before = searches();
    // Asked once, until the cards are there.
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(searches()).toBe(before);
    expect(screen.getByText("Loading the next cards …")).toBeTruthy();
  });

  it("the card size follows the slider and is kept once it rests", () => {
    vi.useFakeTimers();
    renderEditor(initialState.deckEditor);
    const body = () => document.querySelector<HTMLElement>(".deck-editor__body")!;
    expect(body().style.getPropertyValue("--deck-card-scale")).toBe("1");
    const slider = screen.getByRole("slider", { name: "Card size" });
    fireEvent.change(slider, { target: { value: "1.6" } });
    expect(body().style.getPropertyValue("--deck-card-scale")).toBe("1.6");
    act(() => void vi.advanceTimersByTime(CARD_SCALE_SAVE_MS));
    expect(localStorage.getItem(DECK_CARD_SIZE_KEY)).toBe("1.6");
  });

  it("the former size Large opens half again as large", () => {
    localStorage.setItem(DECK_CARD_SIZE_KEY, "large");
    renderEditor(initialState.deckEditor);
    expect(screen.getByRole<HTMLInputElement>("slider", { name: "Card size" }).value).toBe("1.5");
  });

  it("the line between search and deck moves with the arrow keys and is kept", () => {
    renderEditor(initialState.deckEditor);
    const line = screen.getByRole("separator");
    const before = Number(line.getAttribute("aria-valuenow"));
    fireEvent.keyDown(line, { key: "ArrowDown" });
    expect(Number(line.getAttribute("aria-valuenow"))).toBe(before + 5);
    expect(Number(localStorage.getItem(DECK_EDITOR_SPLIT_KEY))).toBeCloseTo(SPLIT_DEFAULT + 0.05, 3);
  });

  it("suggests cards for the deck's commander and marks those added since (phase 079)", () => {
    vi.useFakeTimers();
    const commanderDeck = { ...deck, format: "Commander", text: "1 Sol Ring\n\nCommander\n1 Krenko, Mob Boss\n" };
    let editor = initialState.deckEditor;
    const { sent, onChange, view } = renderEditor(editor, commanderDeck);
    fireEvent.click(screen.getByRole("button", { name: "Suggestions for the commander" }));
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    const search = sent.filter((m) => m.type === "searchCards").at(-1);
    if (search?.type !== "searchCards") throw new Error("no search sent");
    expect(search.suggestFor).toEqual({ commanders: ["Krenko, Mob Boss"], inDeck: ["Sol Ring"] });
    expect(screen.getByText("Loading suggestions …")).toBeTruthy();

    const show = (suggested: { commanders: string[]; withoutData: string[]; sources: string[] }, text: string) => {
      const answer = { ...fixture("cardSearch"), searchId: search.searchId, total: 45, more: true, suggested };
      editor = reducer({ ...initialState, deckEditor: editor }, { type: "server", message: answer }).deckEditor;
      view.rerender(
        <LocaleProvider value="en">
          <DeckEditor
            deck={{ ...commanderDeck, text }}
            editor={editor}
            connected
            onChange={onChange}
            onSend={(m) => sent.push(m)}
            onBack={() => {}}
          />
        </LocaleProvider>,
      );
    };
    const page = "https://edhrec.com/commanders/krenko-mob-boss";
    show({ commanders: ["Krenko, Mob Boss"], withoutData: [], sources: [page] }, commanderDeck.text);
    expect(screen.getByRole("link", { name: "Data from EDHREC" }).getAttribute("href")).toBe(page);
    expect(screen.getByText(/^Often played with Krenko, Mob Boss, the most played cards first/)).toBeTruthy();
    expect(screen.queryByText("In the deck")).toBeNull();

    // An added card stays in its place, marked; the next page still asks with the deck of the first one.
    const searches = () => sent.filter((m) => m.type === "searchCards");
    show({ commanders: [], withoutData: ["Krenko, Mob Boss"], sources: [] }, `1 Grizzly Bears\n${commanderDeck.text}`);
    act(() => void vi.advanceTimersByTime(CHECK_DELAY_MS));
    expect(screen.getAllByText("In the deck")).toHaveLength(1);
    expect(screen.getByText(/^There is no data for Krenko, Mob Boss\./)).toBeTruthy();
    expect(searches().at(-1)).toMatchObject({ searchId: search.searchId, suggestFor: search.suggestFor });

    fireEvent.click(screen.getByRole("button", { name: "Suggestions for the commander" }));
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    expect(searches().at(-1)).toMatchObject({ offset: 0, suggestFor: null });
  });

  it("offers suggestions only for a deck with a commander (phase 079)", () => {
    renderEditor(initialState.deckEditor);
    expect(screen.queryByRole("button", { name: "Suggestions for the commander" })).toBeNull();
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

  it("groups the spells by type and mana value with two switches and remembers them (phase 070)", () => {
    const [bear] = fixture("cardSearch").cards;
    if (!bear) throw new Error("no card in the fixture");
    const editor = { ...initialState.deckEditor, known: { "grizzly bears": bear } };
    const headings = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    const { view } = renderEditor(editor, { ...deck, text: "4 Grizzly Bears\n" });
    fireEvent.click(screen.getByRole("button", { name: "Type" }));
    expect(headings()).toEqual(["Mana 2 (4)", "Creatures (4)"]);
    fireEvent.click(screen.getByRole("button", { name: "Mana value" }));
    expect(headings()).toEqual(["Creatures (4)"]);
    view.unmount();
    renderEditor(editor, { ...deck, text: "4 Grizzly Bears\n" });
    expect(headings()).toEqual(["Creatures (4)"]);
    fireEvent.click(screen.getByRole("button", { name: "Type" }));
    expect(headings()).toEqual(["Spells (4)"]);
  });

  it("explains the search shortcuts and adds a clicked example to the search (phase 070)", () => {
    renderEditor(initialState.deckEditor);
    expect(screen.queryByText("t:goblin")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Search shortcuts" }));
    fireEvent.click(screen.getByText("t:goblin"));
    fireEvent.click(screen.getByText("m:1"));
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("t:goblin m:1");
  });

  it("filter buttons write the search text and follow what is typed (phase 077)", () => {
    localStorage.setItem(DECK_FILTERS_KEY, "open");
    vi.useFakeTimers();
    const { sent } = renderEditor(initialState.deckEditor);
    const text = () => screen.getByRole<HTMLInputElement>("searchbox").value;
    const button = (name: string) => screen.getByRole("button", { name });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "draw a card" } });
    fireEvent.click(button("U"));
    fireEvent.click(button("R"));
    fireEvent.click(button("Instant"));
    expect(text()).toBe('(c:u or c:r) t:instant "draw a card"');
    fireEvent.change(screen.getByLabelText("How the colours are meant"), { target: { value: "atMost" } });
    fireEvent.change(screen.getByLabelText("Add keyword"), { target: { value: "first strike" } });
    expect(text()).toBe('c<=ur t:instant kw:"first strike" "draw a card"');
    act(() => void vi.advanceTimersByTime(SEARCH_DELAY_MS));
    expect(sent.at(-1)).toMatchObject({ type: "searchCards", query: text(), colors: "" });

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "c=g mv<=1 r:rare elf" } });
    expect(button("G").getAttribute("aria-pressed")).toBe("true");
    expect(button("U").getAttribute("aria-pressed")).toBe("false");
    expect(button("1").getAttribute("aria-pressed")).toBe("true");
    expect(button("2").getAttribute("aria-pressed")).toBe("false");
    expect(button("Rare").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText<HTMLSelectElement>("How the colours are meant").value).toBe("exact");

    fireEvent.click(button("Reset filters"));
    expect(text()).toBe("elf");
    expect(screen.getByLabelText<HTMLSelectElement>("How the colours are meant").value).toBe("any");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Reset filters" }).disabled).toBe(true);
  });

  it("the filter bar folds away, which is kept, and its button still counts the filters (phase 077)", () => {
    // Closed at first: the tests' window is small.
    const { view } = renderEditor(initialState.deckEditor);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Creature" }));
    fireEvent.click(screen.getByRole("button", { name: "Filters (1)" }));
    expect(screen.queryByRole("button", { name: "Creature" })).toBeNull();
    expect(screen.getByRole("button", { name: "Filters (1)" }).getAttribute("aria-expanded")).toBe("false");
    view.unmount();
    renderEditor(initialState.deckEditor);
    expect(screen.queryByRole("button", { name: "Creature" })).toBeNull();
  });

  it("changes counts in the list view", () => {
    const { onChange } = renderEditor(initialState.deckEditor);
    fireEvent.click(screen.getByRole("tab", { name: "List" }));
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
    fireEvent.click(screen.getByRole("tab", { name: "List" }));
    expect(
      screen.getByText("No commander, so this deck is for Constructed only. →C moves a card from the main deck here."),
    ).toBeDefined();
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
    fireEvent.click(screen.getByRole("tab", { name: "List" }));
    expect(screen.getByText("Signature spell (0)")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Make Lightning Bolt the signature spell" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: "57 Mountain\n\nCommander\n1 Chandra, Torch of Defiance\n\nSignature Spell\n1 Lightning Bolt\n",
      }),
    );
  });
});
