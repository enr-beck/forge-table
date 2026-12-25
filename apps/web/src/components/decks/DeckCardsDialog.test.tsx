import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientMessage, DraftCard } from "@forge-table/protocol";
import { initialState, reducer, type DeckEditorState } from "../../game/reducer.ts";
import { cardGroup, groupEntries, namesToLookUp } from "../../decks/deckCards.ts";
import { renderIn } from "../../test/render.tsx";
import { DeckCardsDialog } from "./DeckCardsDialog.tsx";

afterEach(cleanup);

const card = (name: string, typeLine: string): DraftCard => ({
  name,
  manaCost: null,
  typeLine,
  text: "",
  power: null,
  toughness: null,
  loyalty: null,
  rarity: "C",
  colors: "",
  setCode: "M21",
  imageKey: null,
});

const bolt = card("Lightning Bolt", "Instant");
const bears = card("Grizzly Bears", "Creature — Bear");
const mountain = card("Mountain", "Basic Land — Mountain");

describe("deck card groups", () => {
  it("puts a card in the first group its type line names", () => {
    expect(cardGroup(card("Ornithopter", "Artifact Creature — Thopter"))).toBe("creature");
    expect(cardGroup(card("Dryad Arbor", "Land Creature — Forest Dryad"))).toBe("creature");
    expect(cardGroup(card("Darksteel Citadel", "Artifact Land"))).toBe("artifact");
    expect(cardGroup(mountain)).toBe("land");
    expect(cardGroup(undefined)).toBe("other");
  });

  it("groups in a fixed order, names sorted, and asks only for names without an answer", () => {
    const known = { "lightning bolt": bolt, mountain };
    const entries = [
      { name: "Mountain", count: 20 },
      { name: "Shock", count: 4 },
      { name: "Lightning Bolt", count: 4 },
    ];
    expect(groupEntries(entries, known).map((g) => [g.group, g.entries.map((e) => e.name)])).toEqual([
      ["instant", ["Lightning Bolt"]],
      ["land", ["Mountain"]],
      ["other", ["Shock"]],
    ]);
    expect(namesToLookUp([...entries, { name: "shock", count: 1 }], known, {})).toEqual(["Shock"]);
    expect(namesToLookUp(entries, known, { shock: true })).toEqual([]);
  });
});

describe("cardLookup in the reducer", () => {
  it("keeps the cards by the name asked and by Forge's name, and the names Forge does not know", () => {
    const state = reducer(initialState, {
      type: "server",
      message: {
        type: "cardLookup",
        cards: [
          { name: "lightning bolt", card: bolt },
          { name: "Lightnig Bolt", card: null },
        ],
      },
    });
    expect(state.deckEditor.known["lightning bolt"]).toBe(bolt);
    expect(state.deckEditor.unknown).toEqual({ "lightnig bolt": true });
  });
});

describe("DeckCardsDialog", () => {
  const text = "4 Lightning Bolt\n2 Grizzly Bears\n20 Mountain\n1 Lightnig Bolt\nSideboard\n3 Grizzly Bears\n";

  it("asks Forge once for the cards it lacks and shows them by type with their copies", () => {
    const sent: ClientMessage[] = [];
    const editor: DeckEditorState = initialState.deckEditor;
    const onSend = (m: ClientMessage) => sent.push(m);
    const ui = (e: DeckEditorState) => (
      <DeckCardsDialog title="My deck" text={text} editor={e} connected onSend={onSend} onClose={() => {}} />
    );
    const { rerender } = renderIn(ui(editor));
    expect(sent).toEqual([
      { type: "lookupCards", names: ["Lightning Bolt", "Grizzly Bears", "Mountain", "Lightnig Bolt"] },
    ]);
    // Before the answer: names only.
    expect(screen.getByText("Lightning Bolt")).toBeTruthy();

    const answered = reducer(
      { ...initialState, deckEditor: editor },
      {
        type: "server",
        message: {
          type: "cardLookup",
          cards: [
            { name: "Lightning Bolt", card: bolt },
            { name: "Grizzly Bears", card: bears },
            { name: "Mountain", card: mountain },
            { name: "Lightnig Bolt", card: null },
          ],
        },
      },
    ).deckEditor;
    rerender(ui(answered));
    expect(sent).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Creatures (2)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Instants (4)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Lands (20)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Other (1)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sideboard (3)" })).toBeTruthy();
    expect(screen.getByText("×20")).toBeTruthy();
    expect(screen.getByText("Forge does not know these cards: Lightnig Bolt")).toBeTruthy();
  });

  it("waits for a precon's text, says when the deck is unknown, and closes", () => {
    const onSend = vi.fn();
    const onClose = vi.fn();
    const editor = initialState.deckEditor;
    const { rerender } = renderIn(
      <DeckCardsDialog
        title="Grave Power"
        text={undefined}
        editor={editor}
        connected
        onSend={onSend}
        onClose={onClose}
      />,
    );
    expect(screen.getByText("Loading the deck …")).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
    rerender(
      <DeckCardsDialog title="Grave Power" text={null} editor={editor} connected onSend={onSend} onClose={onClose} />,
    );
    expect(screen.getByText("The gateway does not know this deck.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});
