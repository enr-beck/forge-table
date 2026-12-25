import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ClientMessage, DraftCard, Precon } from "@forge-table/protocol";
import { initialState, type DeckEditorState } from "../../game/reducer.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { CardImagesProvider } from "../CardImages.tsx";
import { DeckLookupProvider } from "./DeckLookup.tsx";
import { PreconBrowser } from "./PreconBrowser.tsx";
import { SHOWN_PRECONS } from "../../decks/precons.ts";
import { renderIn } from "../../test/render.tsx";

afterEach(cleanup);

/** Two full pages and five more; every second deck is red, the others are blue. */
const precons: Precon[] = Array.from({ length: 2 * SHOWN_PRECONS + 5 }, (_, i) => ({
  id: `p${i}`,
  name: `Deck ${i}`,
  source: "quest",
  kind: "theme",
  set: null,
  setName: null,
  year: null,
  colors: i % 2 === 0 ? "R" : "U",
  formats: [],
  description: null,
  cards: 60,
  commander: false,
  commanders: [],
}));

const sampleCard: DraftCard = {
  name: "",
  manaCost: "{W}{B}",
  typeLine: "Legendary Creature",
  text: "",
  power: "2",
  toughness: "2",
  loyalty: null,
  rarity: "M",
  colors: "WB",
  setCode: "C16",
  imageKey: "c16-1",
};

const rows = () => screen.getAllByRole("listitem").length;

describe("PreconBrowser", () => {
  it("shows more decks on demand until the list is complete, and starts over with a new filter", () => {
    renderIn(
      <PreconBrowser
        precons={precons}
        formats={[]}
        title="Decks"
        action="Play"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(rows()).toBe(SHOWN_PRECONS);
    fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
    expect(rows()).toBe(2 * SHOWN_PRECONS);
    expect(screen.getByText("Decks: 205")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(rows()).toBe(precons.length);
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "R" }));
    expect(rows()).toBe(SHOWN_PRECONS);
    expect(screen.getByRole("button", { name: "Show 3 more" })).toBeTruthy();
  });

  it("groups by kind of product: closed at first, open while searching, and each opens with a click", () => {
    const mixed = precons.slice(0, 6).map((p, i): Precon => ({ ...p, kind: i < 2 ? "duel" : "theme" }));
    renderIn(
      <PreconBrowser
        precons={mixed}
        formats={[]}
        title="Decks"
        action="Play"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    const heads = () => screen.getAllByRole("button", { expanded: false }).map((b) => b.textContent);
    expect(heads()).toEqual(["▸Duel Decks 2", "▸Theme decks 4"]);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /^Duel Decks/ }));
    expect(rows()).toBe(2);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "deck" } });
    expect(rows()).toBe(6);
    fireEvent.click(screen.getByRole("button", { name: /^Theme decks/ }));
    expect(rows()).toBe(2);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(rows()).toBe(2);
  });

  it("names the commanders in each row and shows their cards in the picked one", () => {
    const partners = ["Tymna the Weaver", "Thrasios, Triton Hero"];
    const { container } = renderIn(
      <PreconBrowser
        precons={precons
          .slice(0, 2)
          .map((p, i): Precon => (i === 0 ? { ...p, commander: true, commanders: partners } : p))}
        formats={[]}
        title="Decks"
        action="Play"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    const lines = container.querySelectorAll(".commander-line");
    expect([...lines].map((l) => l.textContent)).toEqual(["Commander: Tymna the Weaver + Thrasios, Triton Hero"]);
    expect(container.querySelector(".deck-face-cards")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Deck 0/ }));
    expect([...container.querySelectorAll(".deck-face-cards .card")].map((c) => c.textContent)).toEqual(partners);
    fireEvent.click(screen.getByRole("button", { name: /^Deck 1/ }));
    expect(container.querySelector(".deck-face-cards")).toBeNull();
  });

  it("shows the commanders' artworks in the rows, asked for in one message, and not in the picked row", async () => {
    const names = ["Tymna the Weaver", "Thrasios, Triton Hero"];
    const decks = precons
      .slice(0, 2)
      .map((p, i): Precon => ({ ...p, commander: true, commanders: names.slice(i, i + 1) }));
    const sent: ClientMessage[] = [];
    const browser = (enabled: boolean, known: DeckEditorState["known"]) => (
      <LocaleProvider value="en">
        <CardImagesProvider enabled={enabled} previewDelay={0}>
          <DeckLookupProvider
            editor={{ ...initialState.deckEditor, known }}
            connected
            send={(m) => {
              sent.push(m);
            }}
          >
            <PreconBrowser
              precons={decks}
              formats={[]}
              title="Decks"
              action="Play"
              onPick={() => undefined}
              onClose={() => undefined}
            />
          </DeckLookupProvider>
        </CardImagesProvider>
      </LocaleProvider>
    );
    const { container, rerender } = render(browser(false, {}));
    expect(sent).toEqual([]);
    rerender(browser(true, {}));
    expect(sent).toEqual([{ type: "lookupCards", names }]);
    const known = Object.fromEntries(names.map((n) => [n.toLowerCase(), { ...sampleCard, name: n }]));
    rerender(browser(true, known));
    const arts = () => [...container.querySelectorAll(".deck-art")];
    expect(arts()).toHaveLength(2);
    expect(arts()[0]?.getAttribute("src")).toContain("crop=art");
    fireEvent.click(screen.getByRole("button", { name: /^Deck 0/ }));
    expect(arts()).toHaveLength(1);
    // The preview of an artwork closes with it: a click opens the row, and no mouseleave comes.
    const art = arts()[0];
    if (art === undefined) throw new Error("no artwork");
    fireEvent.mouseEnter(art, { clientX: 5, clientY: 5 });
    await waitFor(() => expect(document.querySelector(".card-preview")).not.toBeNull());
    fireEvent.click(art);
    expect(arts()).toHaveLength(1);
    expect(document.querySelector(".card-preview")).toBeNull();
    expect(container.querySelectorAll(".deck-face-cards .card")).toHaveLength(1);
  });
});
