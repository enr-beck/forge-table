import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { DraftScreen } from "./DraftScreen.tsx";
import type { DraftInfo, DraftState } from "../../game/reducer.ts";
import { renderIn } from "../../test/render.tsx";
import { fixture, serverMessages } from "../../test/fixtures.ts";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

const drafting = fixture("draft");
const building = serverMessages.filter((m) => m.type === "draft").find((m) => m.phase === "building");
const pack = fixture("draftPack");
const pool = fixture("draftPool").cards;

function info(phase: "lobby" | "drafting" | "building", host = 0): DraftInfo {
  const { type: _type, ...rest } = phase === "building" && building?.type === "draft" ? building : drafting;
  return { ...rest, phase, host };
}

function draftState(seat: number, phase: "lobby" | "drafting" | "building", extra: Partial<DraftState> = {}): DraftState {
  return { seat, info: info(phase), pack: null, pool, log: null, ...extra };
}

function renderDraft(draft: DraftState) {
  const sent: ClientMessage[] = [];
  const onSend = vi.fn((m: ClientMessage) => {
    sent.push(m);
  });
  renderIn(
    <DraftScreen
      draft={draft}
      sets={{ sets: [{ code: "FDN", name: "Foundations" }, { code: "M21", name: "Core Set 2021" }], defaultSet: "FDN" }}
      deckResult={null}
      onSend={onSend}
      onLeave={() => {}}
    />,
  );
  return sent;
}

describe("DraftScreen", () => {
  it("lets the host change settings and start; shows code and seed", () => {
    const sent = renderDraft(draftState(0, "lobby"));
    expect(screen.getByLabelText("Invite code").textContent).toBe("D3KQ7P");
    fireEvent.change(screen.getByRole("combobox", { name: "Set" }), { target: { value: "M21" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Seed/ }), { target: { value: "beef" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply settings" }));
    expect(sent.at(-1)).toEqual({ type: "configureDraft", setCode: "M21", seed: "BEEF", seats: 3 });
    fireEvent.click(screen.getByRole("button", { name: "New random seed" }));
    expect(sent.at(-1)).toEqual({ type: "configureDraft", setCode: "M21", seed: null, seats: 3 });
    fireEvent.click(screen.getByRole("button", { name: "Start draft" }));
    expect(sent.at(-1)).toEqual({ type: "startDraft" });
  });

  it("shows the settings read-only to everyone else", () => {
    renderDraft(draftState(2, "lobby"));
    expect(screen.queryByRole("button", { name: "Start draft" })).toBeNull();
    expect(screen.getByText("The host starts the draft.")).toBeTruthy();
    expect(screen.getByText("Set: Foundations · 3 seats")).toBeTruthy();
  });

  it("picks a card once per pack and shows who is still picking", () => {
    const sent = renderDraft(draftState(2, "drafting", { pack: { ...pack, receivedAt: Date.now() } }));
    expect(screen.getByText("Pack 1 of 3 · pick 4")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toBe("45 s left");
    fireEvent.click(screen.getByRole("button", { name: "Liliana, Dreadhorde General" }));
    expect(sent.at(-1)).toEqual({ type: "draftPick", step: 4, index: 1 });
    // after the click the pack is gone until the gateway sends the next one
    expect(screen.queryByRole("button", { name: "Grizzly Bears" })).toBeNull();
    expect(screen.getByText("Your picks (2)")).toBeTruthy();
  });

  it("waits while others pick; the host may hand an absent seat to the AI", () => {
    const sent = renderDraft(
      draftState(0, "drafting", { pack: { ...pack, cards: [], secondsLeft: null, receivedAt: Date.now() } }),
    );
    expect(screen.getByRole("status").textContent).toBe("Waiting for: Sam");
    // Sam's seat is already picked by the AI in the fixture: no button
    expect(screen.queryByRole("button", { name: "Let the AI pick" })).toBeNull();
    expect(sent).toEqual([]);
  });

  it("builds a deck from the pool plus basic lands and picks an opponent", () => {
    const sent = renderDraft(draftState(2, "building"));
    expect(screen.getByText("Deck (0 cards)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Grizzly Bears" }));
    expect(screen.getByText("Deck (1 cards)")).toBeTruthy();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Forest" }), { target: { value: "16" } });
    expect(screen.getByText("Deck (17 cards)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Use this deck" }));
    expect(sent.at(-1)).toEqual({ type: "submitDraftDeck", main: [1], lands: [0, 0, 0, 0, 16] });
    expect((screen.getByRole("button", { name: "Download pick log" }) as HTMLButtonElement).disabled).toBe(true);
    // Sam (seat 2) has no deck yet in the fixture: Play is disabled; Alex wants to play Sam.
    expect(screen.getByText("wants to play you")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Accept" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("chooses an opponent once the deck is accepted", () => {
    const base = info("building");
    const seats = base.seats.map((s) => (s.seat === 2 ? { ...s, deckOk: true } : s));
    const sent = renderDraft({ ...draftState(2, "building"), info: { ...base, seats } });
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(sent.at(-1)).toEqual({ type: "chooseOpponent", seat: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(sent.at(-1)).toEqual({ type: "chooseOpponent", seat: 1 });
  });
});
