import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import type { ClientMessage, SeatState } from "@forge-table/protocol";
import { fixture } from "../test/fixtures.ts";
import { Lobby } from "./Lobby.tsx";
import { initialState, type RoomInfo } from "../game/reducer.ts";
import { renderIn } from "../test/render.tsx";

afterEach(cleanup);

function seat(n: number, name: string | null, extra: Partial<SeatState> = {}): SeatState {
  return {
    seat: n,
    kind: "human",
    name,
    ready: false,
    connected: true,
    deckOk: false,
    cardBack: null,
    background: null,
    bracket: null,
    ...extra,
  };
}

function renderLobby(seats: readonly SeatState[], mode: RoomInfo["mode"] = "commander") {
  const room: RoomInfo = {
    code: "K7QX2M",
    phase: "lobby",
    seats,
    mode,
    puzzle: null,
    spectators: [],
    scenario: null,
  };
  const noop = () => undefined;
  renderIn(
    <Lobby
      room={room}
      seat={0}
      deckResult={null}
      initialDeck=""
      editor={initialState.deckEditor}
      connected
      onSend={noop}
      onSetDeck={noop}
      onReady={noop}
      onFillWithAi={noop}
      onLeave={noop}
    />,
  );
}

describe("Lobby", () => {
  it("shows the Commander bracket Forge found for each deck (phase 075)", () => {
    renderLobby([seat(0, "Alex", { deckOk: true, bracket: 3 }), seat(1, "Sam")]);
    expect(screen.getAllByText(/^bracket \d\+$|^ab Stufe \d$/).map((e) => e.textContent)).toHaveLength(1);
  });

  it("counts the taken seats and shows each player's status", () => {
    renderLobby([
      seat(0, "Alex", { deckOk: true }),
      seat(1, "Sam", { deckOk: true, ready: true }),
      seat(2, "Kim", { connected: false }),
      seat(3, null),
    ]);
    expect(screen.getByText("3 of 4")).toBeTruthy();
    const rows = within(screen.getByRole("list", { name: "Players" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      "AAlex (you)deck chosen",
      "SSamready",
      "KKimdisconnected",
      "Free seat – waiting for a friend …",
    ]);
    expect(rows[1]?.className).toContain("lobby__seat--ready");
    expect(screen.getByText("Commander")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fill free seats with the AI" })).toBeTruthy();
  });

  it("Momir Basic: no deck to choose, the room says what Forge builds (phase 073)", () => {
    renderLobby([seat(0, "Alex", { deckOk: true }), seat(1, null)], "momirBasic");
    expect(screen.getByText("Forge builds the deck: 60 basic lands, 12 of each kind.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Ready" }).disabled).toBe(false);
  });

  it("Forge's decks of the room's mode can be chosen here too (fix after phase 050)", () => {
    const sent: ClientMessage[] = [];
    const room: RoomInfo = {
      code: "K7QX2M",
      phase: "lobby",
      seats: [seat(0, "Alex"), seat(1, "Krenko (AI)", { kind: "ai", ready: true, deckOk: true })],
      mode: "commander",
      puzzle: null,
      spectators: [],
      scenario: null,
    };
    const noop = () => undefined;
    const lobby = (editor: typeof initialState.deckEditor) => (
      <LocaleProvider value="en">
        <Lobby
          room={room}
          seat={0}
          deckResult={null}
          initialDeck=""
          editor={editor}
          connected
          onSend={(m) => sent.push(m)}
          onSetDeck={noop}
          onReady={noop}
          onFillWithAi={noop}
          onLeave={noop}
        />
      </LocaleProvider>
    );
    const view = render(lobby(initialState.deckEditor));
    // No own deck with a Commander section: the list says where decks come from.
    fireEvent.click(screen.getByRole("combobox", { name: "Saved or sample deck" }));
    expect(screen.getByText(/None of your decks fits this game mode yet/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Forge's decks…" }));
    expect(sent.filter((m) => m.type === "getPrecons")).toHaveLength(1);
    const precons = fixture("precons").decks;
    view.rerender(lobby({ ...initialState.deckEditor, precons }));
    // A Commander room offers only Forge's Commander decks.
    expect(screen.getByText("Decks: 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Elven Empire/ }));
    fireEvent.click(screen.getByRole("button", { name: "Play this deck" }));
    const id = "commander:Elven Empire [KHC] [2021]";
    expect(sent.at(-1)).toEqual({ type: "getPreconDeck", id });
    view.rerender(
      lobby({ ...initialState.deckEditor, precons, preconTexts: { [id]: "99 Forest\nCommander\n1 Lathril" } }),
    );
    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Your deck (text list)" }).value).toBe(
      "99 Forest\nCommander\n1 Lathril",
    );
  });
});
