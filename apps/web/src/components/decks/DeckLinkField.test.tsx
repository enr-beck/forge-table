import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { initialState, type DeckEditorState } from "../../game/reducer.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { DeckLinkField } from "./DeckLinkField.tsx";

afterEach(cleanup);

const LINK = "https://moxfield.com/decks/abc123";

function setup() {
  const sent: ClientMessage[] = [];
  const decks: string[][] = [];
  const field = (link: DeckEditorState["link"], connected = true) => (
    <LocaleProvider value="en">
      <DeckLinkField
        editor={{ ...initialState.deckEditor, link }}
        connected={connected}
        onSend={(m) => sent.push(m)}
        onDeck={(name, text) => decks.push([name, text])}
      />
    </LocaleProvider>
  );
  const view = render(field(null));
  fireEvent.change(screen.getByLabelText("Load a deck from a link"), { target: { value: ` ${LINK} ` } });
  fireEvent.click(screen.getByRole("button", { name: "Load deck" }));
  return {
    sent,
    decks,
    answer: (link: DeckEditorState["link"], connected = true) => view.rerender(field(link, connected)),
  };
}

describe("DeckLinkField (phase 075)", () => {
  it("asks the gateway once and hands over the answer to its own link once", () => {
    const { sent, decks, answer } = setup();
    expect(sent).toEqual([{ type: "loadDeckLink", link: LINK }]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Loading…" }).disabled).toBe(true);
    answer({ link: "https://moxfield.com/decks/other", name: "Other", deck: "1 Island", problem: null });
    expect(decks).toEqual([]);
    const own = { link: LINK, name: "Burn", deck: "20 Mountain", problem: null };
    answer(own);
    answer(own);
    expect(decks).toEqual([["Burn", "20 Mountain"]]);
    expect(screen.getByRole("button", { name: "Load deck" })).toBeTruthy();
  });

  it("shows the reason when a deck cannot be loaded and keeps the link", () => {
    const { decks, answer } = setup();
    answer({ link: LINK, name: null, deck: null, problem: "HTTP 404" });
    expect(screen.getByRole("alert").textContent).toContain("HTTP 404");
    expect(screen.getByRole<HTMLInputElement>("textbox").value).toContain(LINK);
    expect(decks).toEqual([]);
  });

  it("can be tried again after the connection was lost", () => {
    const { answer } = setup();
    answer(null, false);
    answer(null);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Load deck" }).disabled).toBe(false);
  });

  it("names the link forms each site's reader takes and what a link brings in behind its ? button", () => {
    setup();
    expect(screen.queryAllByRole("listitem")).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Which links work?" }));
    const forms = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(forms).toEqual([
      "moxfield.com/decks/…",
      "archidekt.com/decks/123…",
      "tappedout.net/mtg-decks/…",
      "mtggoldfish.com/deck/123…",
    ]);
    expect(screen.getByText(/Private decks cannot be loaded/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Which links work?" }));
    expect(screen.queryAllByRole("listitem")).toEqual([]);
  });
});
