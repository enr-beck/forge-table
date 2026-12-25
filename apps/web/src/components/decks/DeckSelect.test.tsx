import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { DeckSelect } from "./DeckSelect.tsx";
import { initialState, type DeckEditorState, type DeckFacts } from "../../game/reducer.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { legalityKey } from "../../decks/deckLegality.ts";
import { groupByStyle } from "../../decks/sampleStyles.ts";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { resetFavouritesForTests } from "../../decks/favourites.ts";
import { renderIn } from "../../test/render.tsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetFavouritesForTests();
});

const burn: SavedDeck = { id: "d1", name: "Burn", text: "60 Mountain", format: null, updatedAt: 2 };
const azorius: SavedDeck = { id: "d2", name: "Azorius", text: "30 Island\n30 Plains", format: null, updatedAt: 1 };

function facts(colors: string): DeckFacts {
  return { colors, formats: [], unknownCards: [], problems: [], formatProblems: [], analysis: null, bracket: null };
}
const answered: DeckEditorState = {
  ...initialState.deckEditor,
  legality: { [legalityKey(burn)]: facts("R"), [legalityKey(azorius)]: facts("WU") },
};

function renderSelect({ deck = "", editor = initialState.deckEditor, connected = true } = {}) {
  const sent: ClientMessage[] = [];
  const picked: string[] = [];
  renderIn(
    <DeckSelect
      deck={deck}
      saved={[burn, azorius]}
      mode="constructed"
      editor={editor}
      connected={connected}
      onSend={(m) => sent.push(m)}
      onPick={(text) => picked.push(text)}
    />,
  );
  return { sent, picked, field: screen.getByRole("combobox", { name: "Saved or sample deck" }) };
}

function askedIds(sent: readonly ClientMessage[]): string[] {
  return sent.flatMap((m) => (m.type === "checkDeckFormats" ? m.decks.map((d) => d.id) : []));
}

function activeName(field: HTMLElement): string | null | undefined {
  return document.getElementById(field.getAttribute("aria-activedescendant") ?? "")?.textContent;
}

describe("DeckSelect", () => {
  it("shows Forge's colours as mana symbols in the field and in the list, and picks a deck", () => {
    const { field, picked } = renderSelect({ deck: burn.text, editor: answered });
    expect(field.textContent).toBe("BurnR");
    fireEvent.click(field);
    const mine = within(screen.getByRole("group", { name: "My decks" }));
    expect(mine.getAllByRole("option").map((o) => o.textContent)).toEqual(["BurnR", "AzoriusWU"]);
    fireEvent.click(mine.getByText("Azorius"));
    expect(picked).toEqual([azorius.text]);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("asks Forge about the shown deck at once and about the others when the list opens", () => {
    const { field, sent } = renderSelect({ deck: burn.text });
    expect(askedIds(sent)).toEqual([legalityKey(burn)]);
    fireEvent.click(field);
    expect(askedIds(sent)).toHaveLength(2 + sampleDecks.length);
    expect(new Set(askedIds(sent)).size).toBe(2 + sampleDecks.length);
  });

  it("works without a connection, only without colours", () => {
    const { field, sent } = renderSelect({ deck: burn.text, editor: answered, connected: false });
    expect(field.textContent).toBe("Burn");
    fireEvent.click(field);
    expect(screen.getAllByRole("option")).toHaveLength(2 + sampleDecks.length);
    expect(sent).toEqual([]);
  });

  it("is used with the keyboard: arrows, End, typing a name, Enter and Escape", () => {
    const { field, picked } = renderSelect({ deck: burn.text });
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(activeName(field)).toBe("Burn");
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(activeName(field)).toBe("Azorius");
    fireEvent.keyDown(field, { key: "End" });
    expect(activeName(field)).toBe(groupByStyle(sampleDecks).at(-1)?.items.at(-1)?.name);
    fireEvent.keyDown(field, { key: "b" });
    fireEvent.keyDown(field, { key: "u" });
    expect(activeName(field)).toMatch(/^Bu/);
    fireEvent.keyDown(field, { key: "Home" });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(picked).toEqual([burn.text]);

    fireEvent.keyDown(field, { key: "ArrowDown" });
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(picked).toHaveLength(1);
  });

  it("filters the list by colour; the chosen deck stays in the field", () => {
    const { field, picked } = renderSelect({ deck: burn.text, editor: answered });
    fireEvent.click(field);
    const names = () => screen.queryAllByRole("option").map((o) => o.textContent);
    fireEvent.click(screen.getByRole("button", { name: "U" }));
    expect(names()).toEqual(["AzoriusWU"]);
    expect(field.textContent).toBe("BurnR");
    fireEvent.click(screen.getByRole("checkbox", { name: "Exactly these colours" }));
    expect(names()).toEqual([]);
    expect(screen.getByText("No deck matches the filter.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "W" }));
    fireEvent.keyDown(field, { key: "Enter" });
    expect(picked).toEqual([azorius.text]);
  });

  it("stays open while the focus is on the filter; Escape there goes back to the field", () => {
    const { field } = renderSelect({ editor: answered });
    fireEvent.click(field);
    const blue = screen.getByRole("button", { name: "U" });
    act(() => {
      field.focus();
      blue.focus();
    });
    expect(screen.queryByRole("listbox")).not.toBeNull();
    fireEvent.keyDown(blue, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  it("closes when the field loses the focus or the page scrolls, not when the list scrolls", () => {
    const { field } = renderSelect();
    fireEvent.click(field);
    fireEvent.scroll(screen.getByRole("listbox"));
    expect(screen.queryByRole("listbox")).not.toBeNull();
    fireEvent.scroll(document);
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(field);
    fireEvent.blur(field);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("names the commander below a deck with one", () => {
    const elves: SavedDeck = {
      ...burn,
      id: "d3",
      name: "Elves",
      text: "99 Forest\nCommander\n1 Lathril, Blade of the Elves",
    };
    renderIn(
      <DeckSelect
        deck=""
        saved={[elves]}
        mode="commander"
        editor={initialState.deckEditor}
        connected={false}
        onSend={() => undefined}
        onPick={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option").textContent).toBe("ElvesLathril, Blade of the Elves");
  });
});
