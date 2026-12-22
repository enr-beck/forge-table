import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import type { SeatState } from "@forge-table/protocol";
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
    ...extra,
  };
}

function renderLobby(seats: readonly SeatState[]) {
  const room: RoomInfo = {
    code: "K7QX2M",
    phase: "lobby",
    seats,
    mode: "commander",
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
});
