import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ClientMessage, DraftCard } from "@forge-table/protocol";
import { initialState, type DeckEditorState } from "../../game/reducer.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { PREVIEW_DELAY_MS } from "../../game/timings.ts";
import { CardImagesProvider } from "../CardImages.tsx";
import { DeckGuide } from "./DeckGuide.tsx";
import { DeckLookupProvider } from "./DeckLookup.tsx";
import { DeckNotes } from "./DeckNotes.tsx";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const bolt: DraftCard = {
  name: "Lightning Bolt",
  manaCost: "{R}",
  typeLine: "Instant",
  text: "Lightning Bolt deals 3 damage to any target.",
  power: null,
  toughness: null,
  loyalty: null,
  rarity: "C",
  colors: "R",
  setCode: "M21",
  imageKey: null,
};

const guide = {
  plan: "Burn them with [[Bolt|Lightning Bolt]], also Shock.",
  cards: "[[Mountain]] is a land.",
  tips: "Aim at faces.",
};
const deckText = "4 Lightning Bolt\n4 Shock\n20 Mountain";
const notes = "Hold Shock for blockers.";

function tree(editor: DeckEditorState, connected: boolean, send: (m: ClientMessage) => void) {
  return (
    <LocaleProvider value="en">
      <CardImagesProvider enabled={false}>
        <DeckLookupProvider editor={editor} connected={connected} send={send}>
          <DeckGuide guide={guide} />
          <DeckNotes deck={{ id: "d", name: "Burn", text: deckText, format: null, notes, updatedAt: 0 }} />
        </DeckLookupProvider>
      </CardImagesProvider>
    </LocaleProvider>
  );
}

const renderGuide = (editor: DeckEditorState, connected: boolean, send: (m: ClientMessage) => void) =>
  render(tree(editor, connected, send));

describe("card names in deck guides and notes", () => {
  it("asks Forge for a text's marked cards on the first hover and shows the card once it is known", () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const editor = initialState.deckEditor;
    const view = renderGuide(editor, true, send);
    expect(send).not.toHaveBeenCalled();
    // In a guide only the markup counts: "Shock" is in the deck but not marked.
    expect(screen.queryByText("Shock", { selector: ".deck-guide .card-mention" })).toBeNull();

    fireEvent.mouseEnter(screen.getByText("Bolt"));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ type: "lookupCards", names: ["Lightning Bolt"] });

    // The answer arrives while the pointer still rests on the name: the preview opens.
    const answered = { ...editor, known: { "lightning bolt": bolt }, unknown: { mountain: true as const } };
    view.rerender(tree(answered, true, send));
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS));
    expect(screen.getByRole("tooltip")).toBeDefined();
    expect(screen.getAllByText(/deals 3 damage/).length).toBeGreaterThan(0);
    // A name Forge does not know is plain text, without its markup.
    expect(screen.getByText("Mountain is a land.").querySelector(".card-mention")).toBeNull();
  });

  it("finds the deck's card names in notes without markup", () => {
    const send = vi.fn();
    renderGuide(initialState.deckEditor, true, send);
    fireEvent.mouseEnter(screen.getByText("Shock", { selector: ".deck-notes .card-mention" }));
    expect(send).toHaveBeenCalledWith({ type: "lookupCards", names: ["Shock"] });
  });

  it("shows the names as plain text without a connection", () => {
    const send = vi.fn();
    const { container } = renderGuide(initialState.deckEditor, false, send);
    expect(container.querySelector(".card-mention")).toBeNull();
    expect(screen.getByText("Burn them with Bolt, also Shock.")).toBeDefined();
  });
});
