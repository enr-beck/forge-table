import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, fireEvent, screen, within } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { initialState, type DeckEditorState } from "../../game/reducer.ts";
import { legalityKey } from "../../decks/deckLegality.ts";
import type { SampleDeck } from "../../decks/sampleDecks.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { renderIn } from "../../test/render.tsx";
import { splitProblem } from "./DeckFacts.tsx";
import { DeckTextFacts } from "./DeckTextFacts.tsx";
import { SampleDeckBrowser, sampleCheckable } from "./SampleDeckBrowser.tsx";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const facts = (formats: string[], colors: string) => ({
  formats,
  colors,
  unknownCards: [],
  problems: [],
  formatProblems: [],
  analysis: null,
  bracket: null,
});

describe("splitProblem", () => {
  it("splits Forge's text into its first line and the cards it names", () => {
    expect(splitProblem("The following cards are not legal:\n\nA\nB\n")).toEqual({
      head: "The following cards are not legal:",
      cards: ["A", "B"],
    });
    expect(splitProblem("The deck should have at least 60 cards")).toEqual({
      head: "The deck should have at least 60 cards",
      cards: [],
    });
  });
});

describe("DeckTextFacts", () => {
  it("asks once typing pauses and shows colours, formats and Forge's reasons", () => {
    vi.useFakeTimers();
    const sent: ClientMessage[] = [];
    const editor = (legality: DeckEditorState["legality"]): DeckEditorState => ({
      ...initialState.deckEditor,
      legality,
    });
    const field = (text: string, state: DeckEditorState) => (
      <LocaleProvider value="en">
        <DeckTextFacts scope="player" text={text} editor={state} connected onSend={(m) => sent.push(m)} />
      </LocaleProvider>
    );
    const view = render(field("4 Lightning Bolt", editor({})));
    expect(sent).toHaveLength(1);
    view.rerender(field("4 Lightning Bolt\n5", editor({})));
    view.rerender(field("4 Lightning Bolt\n56 Mountain", editor({})));
    expect(sent).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(1000));
    expect(sent).toHaveLength(2);
    const key = legalityKey({ id: "typed:player", text: "4 Lightning Bolt\n56 Mountain" });
    expect(sent[1]).toEqual({ type: "checkDeckFormats", decks: [{ id: key, deck: "4 Lightning Bolt\n56 Mountain" }] });
    view.rerender(
      field(
        "4 Lightning Bolt\n56 Mountain",
        editor({
          [key]: {
            ...facts(["Modern"], "R"),
            formatProblems: [{ format: "Standard", problem: "Not legal:\nLightning Bolt" }],
          },
        }),
      ),
    );
    expect(screen.getByText("Modern")).toBeTruthy();
    expect(screen.getByTitle("Colours")).toBeTruthy();
    fireEvent.click(screen.getByText("Why not in the other formats?"));
    expect(screen.getByText("Standard:")).toBeTruthy();
  });

  it("asks nothing without a connection", () => {
    const sent: ClientMessage[] = [];
    renderIn(
      <DeckTextFacts
        scope="ai"
        text="60 Mountain"
        editor={initialState.deckEditor}
        connected={false}
        onSend={(m) => sent.push(m)}
      />,
    );
    expect(sent).toEqual([]);
  });
});

describe("SampleDeckBrowser", () => {
  const decks: SampleDeck[] = [
    { id: "red", name: "Red", text: "4 Lightning Bolt\n56 Mountain" },
    { id: "green", name: "Green", text: "4 Grizzly Bears\n56 Forest" },
  ];
  const red = decks[0]!;
  const green = decks[1]!;
  const editor: DeckEditorState = {
    ...initialState.deckEditor,
    formats: ["Modern", "Pauper"],
    legality: {
      [legalityKey(sampleCheckable(red))]: facts(["Modern", "Pauper"], "R"),
      [legalityKey(sampleCheckable(green))]: facts(["Pauper"], "G"),
    },
  };

  it("shows each sample deck's formats, filters by format and copies one", () => {
    const picked: SampleDeck[] = [];
    renderIn(
      <SampleDeckBrowser
        decks={decks}
        editor={editor}
        connected
        onSend={() => {}}
        onPick={(d) => picked.push(d)}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Sample decks" });
    expect(within(dialog).getAllByText("Pauper")).toHaveLength(3); // two chips + the filter option
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Format" }), { target: { value: "Modern" } });
    expect(within(dialog).queryByText("Green")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy to my decks" }));
    expect(picked).toEqual([red]);
  });
});
