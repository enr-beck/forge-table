import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ClientMessage } from "@forge-table/protocol";
import { loadCubes } from "../../decks/cubeStore.ts";
import { DraftScreen } from "./DraftScreen.tsx";
import { DraftRatingsProvider, type DraftRatings } from "./DraftRatings.tsx";
import type { DraftInfo, DraftState } from "../../game/reducer.ts";
import { LocaleProvider } from "../../i18n/I18nContext.tsx";
import { renderIn } from "../../test/render.tsx";
import { fixture, serverMessages } from "../../test/fixtures.ts";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

const drafting = fixture("draft");
const building = serverMessages.filter((m) => m.type === "draft").find((m) => m.phase === "building");
const pack = fixture("draftPack");
const pool = fixture("draftPool").cards;

function info(phase: "lobby" | "drafting" | "building", host = 0): DraftInfo {
  const { type: _type, ...rest } = phase === "building" && building?.type === "draft" ? building : drafting;
  return { ...rest, phase, host };
}

function draftState(
  seat: number,
  phase: "lobby" | "drafting" | "building",
  extra: Partial<DraftState> = {},
): DraftState {
  return { seat, info: info(phase), pack: null, pool, log: null, suggestedLands: null, suggestedDeck: null, ...extra };
}

function renderDraft(draft: DraftState, ratings?: DraftRatings) {
  const sent: ClientMessage[] = [];
  const onSend = vi.fn((m: ClientMessage) => {
    sent.push(m);
  });
  const screenUi = (
    <DraftScreen
      draft={draft}
      sets={{
        sets: [
          { code: "FDN", name: "Foundations" },
          { code: "M21", name: "Core Set 2021" },
        ],
        defaultSet: "FDN",
        cubes: fixture("draftSets").cubes,
        themes: [...fixture("draftSets").themes, { id: "NEW_ONE", name: "Forge's new theme", sets: 5 }],
      }}
      deckResult={null}
      onSend={onSend}
      onLeave={() => {}}
    />
  );
  renderIn(ratings ? <DraftRatingsProvider value={ratings}>{screenUi}</DraftRatingsProvider> : screenUi);
  return sent;
}

describe("DraftScreen", () => {
  it("lets the host change settings and start; shows code and seed", () => {
    const sent = renderDraft(draftState(0, "lobby"));
    expect(screen.getByLabelText("Invite code").textContent).toBe("D3KQ7P");
    fireEvent.change(screen.getByRole("combobox", { name: "Set" }), { target: { value: "M21" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Seed/ }), { target: { value: "beef" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply settings" }));
    expect(sent.at(-1)).toEqual({
      type: "configureDraft",
      format: "draft",
      bestOf: 3,
      setCode: "M21",
      seed: "BEEF",
      seats: 3,
      setMode: "one",
      setCodes: null,
      cube: null,
      theme: null,
      keepSeed: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "New random seed" }));
    expect(sent.at(-1)).toEqual({
      type: "configureDraft",
      format: "draft",
      bestOf: 3,
      setCode: "M21",
      seed: null,
      seats: 3,
      setMode: "one",
      setCodes: null,
      cube: null,
      theme: null,
      keepSeed: false,
    });
    // Phase 012: format and match length.
    fireEvent.change(screen.getByRole("combobox", { name: /^Format/ }), { target: { value: "sealed" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Matches" }), { target: { value: "1" } });
    expect(screen.getByText("Every player opens six boosters and builds a deck from them. No picking.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apply settings" }));
    expect(sent.at(-1)).toEqual({
      type: "configureDraft",
      format: "sealed",
      bestOf: 1,
      setCode: "M21",
      seed: null,
      seats: 3,
      setMode: "one",
      setCodes: null,
      cube: null,
      theme: null,
      keepSeed: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Start draft" }));
    expect(sent.at(-1)).toEqual({ type: "startDraft" });
  });

  const lobby = (seat: number, seed: string | null) => draftState(seat, "lobby", { info: { ...info("lobby"), seed } });

  it("shows the host the seed they typed, or that it is random; a guest sees neither", () => {
    renderDraft(lobby(0, "000000000000BEEF"));
    expect(screen.getAllByText("000000000000BEEF")).toHaveLength(1);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: /Seed/ }).value).toBe("000000000000BEEF");
    cleanup();
    renderDraft(lobby(0, null));
    expect(screen.getByText("random")).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: /Seed/ }).placeholder).toBe("random");
    cleanup();
    renderDraft(lobby(1, null));
    expect(screen.queryByText("Seed")).toBeNull();
    expect(screen.queryByText("random")).toBeNull();
  });

  it("draws a random seed once the host has emptied the field", () => {
    const sent = renderDraft(lobby(0, "000000000000BEEF"));
    fireEvent.change(screen.getByRole("textbox", { name: /Seed/ }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply settings" }));
    expect(sent.at(-1)).toMatchObject({ seed: null, keepSeed: false });
  });

  it("changes the number of seats at once, without the edits not applied yet", () => {
    const sent = renderDraft(draftState(0, "lobby"));
    fireEvent.change(screen.getByRole("combobox", { name: "Matches" }), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Seats" }), { target: { value: "4" } });
    expect(sent.at(-1)).toMatchObject({ type: "configureDraft", seats: 4, bestOf: 3, keepSeed: true });
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Matches" }).value).toBe("1");
  });

  it("lets the host choose a set per pack round or random sets (phase 052)", () => {
    const sent = renderDraft(draftState(0, "lobby"));
    fireEvent.change(screen.getByRole("combobox", { name: /^Cards from/ }), { target: { value: "perRound" } });
    expect(screen.queryByRole("combobox", { name: "Set" })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Pack 2" }), { target: { value: "M21" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply settings" }));
    expect(sent.at(-1)).toMatchObject({ setMode: "perRound", setCodes: ["FDN", "M21", "FDN"] });

    fireEvent.change(screen.getByRole("combobox", { name: /^Cards from/ }), { target: { value: "random" } });
    expect(screen.getByText("Apply to draw the sets.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Draw new sets" }));
    expect(sent.at(-1)).toMatchObject({ setMode: "random", setCodes: null, seed: null });
  });

  it("draws random sets from a theme at once; an unknown theme keeps Forge's name", () => {
    const sent = renderDraft(draftState(0, "lobby"));
    fireEvent.change(screen.getByRole("combobox", { name: /^Cards from/ }), { target: { value: "random" } });
    const theme = screen.getByRole<HTMLSelectElement>("combobox", { name: "Theme" });
    expect([...theme.options].map((o) => o.text)).toEqual([
      "All sets (2 sets)",
      "Core sets (20 sets)",
      "Plane: Ravnica (9 sets)",
      "Forge's new theme (5 sets)",
    ]);
    fireEvent.change(theme, { target: { value: "RAVNICA" } });
    expect(sent.at(-1)).toMatchObject({ setMode: "random", theme: "RAVNICA", seed: null, keepSeed: true });
    fireEvent.change(theme, { target: { value: "" } });
    expect(sent.at(-1)).toMatchObject({ setMode: "random", theme: null });
  });

  it("drafts from one of Forge's cubes or an own list, pasted and saved in the lobby", () => {
    const sent = renderDraft(draftState(0, "lobby"));
    fireEvent.change(screen.getByRole("combobox", { name: /^Cards from/ }), { target: { value: "cube" } });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Apply settings" }).disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Cube" }), { target: { value: "forge:LSVCube" } });
    expect(sent.at(-1)).toMatchObject({ setMode: "cube", cube: { id: "LSVCube", name: null, text: null } });

    fireEvent.click(screen.getByRole("button", { name: "Paste a new list" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Name of the cube" }), { target: { value: "Pauper night" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Card list" }), { target: { value: "2 Shock" } });
    fireEvent.click(screen.getByRole("button", { name: "Save cube" }));
    expect(sent.at(-1)).toMatchObject({ setMode: "cube", cube: { id: null, name: "Pauper night", text: "2 Shock" } });
    expect(loadCubes()).toMatchObject([{ name: "Pauper night", text: "2 Shock" }]);
    // Until the gateway has taken the list, the form stays open (Forge may not know a card).
    expect(screen.getByRole("textbox", { name: "Card list" })).toBeTruthy();
    expect(screen.getByText("Not in use yet.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Really delete" }));
    expect(loadCubes()).toEqual([]);
  });

  it("shows the gateway's cube and blocks the start when it is too small for the seats", () => {
    const message = serverMessages.find((m) => m.type === "draft" && m.setMode === "cube");
    if (message?.type !== "draft" || message.cube === null) throw new Error("fixture missing");
    const { type: _type, ...rest } = message;
    const start = () => screen.getByRole<HTMLButtonElement>("button", { name: "Start draft" });

    const sent = renderDraft(draftState(0, "lobby", { info: rest }));
    expect(screen.getByText("405 cards, enough for 8 seats.")).toBeTruthy();
    expect(start().disabled).toBe(false);
    fireEvent.change(screen.getByRole("combobox", { name: "Seats" }), { target: { value: "4" } });
    expect(sent.at(-1)).toMatchObject({ seats: 4, setMode: "cube", cube: null });
    cleanup();

    const seat = rest.seats[1]!;
    const three = [...rest.seats, { ...seat, seat: 2 }];
    renderDraft(draftState(0, "lobby", { info: { ...rest, seats: three, cube: { ...message.cube, draftSeats: 2 } } }));
    expect(start().disabled).toBe(true);
    expect(screen.getByText(/The cube is enough for 2 seats, not 3/)).toBeTruthy();
  });

  it("shows the drawn sets of a random draft", () => {
    const random = serverMessages.find((m) => m.type === "draft" && m.setMode === "random");
    if (random?.type !== "draft") throw new Error("fixture missing");
    const { type: _type, ...rest } = random;
    renderDraft({
      seat: 0,
      info: { ...rest, phase: "lobby", host: 0 },
      pack: null,
      pool,
      log: null,
      suggestedLands: null,
      suggestedDeck: null,
    });
    const list = screen.getByRole("list", { name: "Drawn sets" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Foundations (FDN)", "Duskmourn: House of Horror (DSK)", "Core Set 2021 (M21)"]);
  });

  it("shows the settings read-only to everyone else", () => {
    renderDraft(draftState(2, "lobby"));
    expect(screen.queryByRole("button", { name: "Start draft" })).toBeNull();
    expect(screen.getByText("The host starts the draft.")).toBeTruthy();
    expect(screen.getByText("Booster draft · Best of three · set: Foundations · 3 seats")).toBeTruthy();
  });

  it("picks a card once per pack and shows who is still picking", () => {
    const sent = renderDraft(draftState(2, "drafting", { pack: { ...pack, receivedAt: Date.now() } }));
    expect(screen.getByText("Pack 1 of 3 · pick 4")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toBe("45 s left");
    // the mythic comes first on screen, but is picked by its place in the gateway's pack (index 1)
    const shown = within(screen.getByRole("region", { name: "Your pack" })).getAllByRole("button");
    expect(shown[0]).toBe(screen.getByRole("button", { name: "Liliana, Dreadhorde General" }));
    fireEvent.click(screen.getByRole("button", { name: "Liliana, Dreadhorde General" }));
    expect(sent.at(-1)).toEqual({ type: "draftPick", step: 4, index: 1 });
    // after the click the pack is gone until the gateway sends the next one
    expect(screen.queryByRole("button", { name: "Grizzly Bears" })).toBeNull();
    expect(screen.getByText("Your picks (2)")).toBeTruthy();
  });

  it("phase 058: no scores unless switched on", () => {
    renderDraft(draftState(2, "drafting", { pack: { ...pack, receivedAt: Date.now() } }));
    expect(screen.queryByTitle(/pick score/)).toBeNull();
    expect(screen.queryByTitle(/pick tip/)).toBeNull();
    expect(screen.queryByRole("group", { name: "Sort:" })).toBeNull();
  });

  it("phase 058: shows Forge's score on ranked cards and sorts the pack by it", () => {
    const onSortByRating = vi.fn();
    const pending = { ...pack, receivedAt: Date.now() };
    renderDraft(draftState(2, "drafting", { pack: pending }), { show: true, sortByRating: false, onSortByRating });
    const region = within(screen.getByRole("region", { name: "Your pack" }));
    // Grizzly Bears is ranked (31), Liliana has no ranking in the fixture: no badge
    expect(region.getByTitle("Forge's pick score in this set: 31 of 100").textContent).toBe("31");
    expect(region.getAllByTitle(/pick score/)).toHaveLength(1);
    // Forge's pick tip (phase 060): the fixture's topPicks [1, 0] put Liliana first, the bears second
    expect(region.getByTitle(/pick tip: its AI would take this card as no\. 1/).textContent).toBe("1");
    expect(region.getByTitle(/as no\. 2/).textContent).toBe("2");
    fireEvent.click(region.getByRole("button", { name: "Score" }));
    expect(onSortByRating).toHaveBeenCalledWith(true);
    cleanup();
    renderDraft(draftState(2, "drafting", { pack: pending }), { show: true, sortByRating: true, onSortByRating });
    const cards = within(screen.getByRole("region", { name: "Your pack" }))
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-pressed") === null);
    expect(cards[0]).toBe(screen.getByRole("button", { name: "Grizzly Bears" }));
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
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Download pick log" }).disabled).toBe(true);
    // Sam (seat 2) has no deck yet in the fixture: Play is disabled; Alex wants to play Sam.
    expect(screen.getByText("wants to play you")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Accept" }).disabled).toBe(true);
  });

  it("shows copies of a card once with a count and moves one copy per click", () => {
    const bear = pool[1]!;
    const sent = renderDraft(draftState(2, "building", { pool: [bear, bear, bear] }));
    const region = (name: string) => within(screen.getByRole("region", { name }));
    expect(region("Sideboard").getAllByRole("button")).toHaveLength(1);
    expect(region("Sideboard").getByText("×3")).toBeTruthy();
    fireEvent.click(region("Sideboard").getByRole("button", { name: "Grizzly Bears" }));
    expect(region("Sideboard").getByText("×2")).toBeTruthy();
    expect(region("Deck").getByRole("button", { name: "Grizzly Bears" })).toBeTruthy();
    expect(region("Deck").queryByText(/×/)).toBeNull(); // a single copy has no count
    fireEvent.click(region("Sideboard").getByRole("button", { name: "Grizzly Bears" }));
    fireEvent.click(screen.getByRole("button", { name: "Use this deck" }));
    expect(sent.at(-1)).toEqual({ type: "submitDraftDeck", main: [0, 1], lands: [0, 0, 0, 0, 0] });
  });

  it("phase 061: fills in Forge's deck suggestion and brings the own deck back", () => {
    const sent: ClientMessage[] = [];
    const screenFor = (suggestedDeck: DraftState["suggestedDeck"]) => (
      <LocaleProvider value="en">
        <DraftScreen
          draft={draftState(2, "building", { suggestedDeck })}
          sets={null}
          deckResult={null}
          onSend={(m) => void sent.push(m)}
          onLeave={() => {}}
        />
      </LocaleProvider>
    );
    const submitted = () => {
      fireEvent.click(screen.getByRole("button", { name: "Use this deck" }));
      return sent.at(-1);
    };
    const suggestion = { main: [0], lands: [0, 0, 8, 0, 9] };
    // an answer from before this screen was opened changes nothing
    const view = render(screenFor({ ...suggestion }));
    expect(submitted()).toEqual({ type: "submitDraftDeck", main: [], lands: [0, 0, 0, 0, 0] });
    fireEvent.click(screen.getByRole("button", { name: "Grizzly Bears" })); // the own deck: card 1
    expect(screen.queryByRole("button", { name: "Back to my deck" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Suggest deck" }));
    expect(sent.at(-1)).toEqual({ type: "suggestDeck" });
    view.rerender(screenFor({ ...suggestion }));
    expect(submitted()).toEqual({ type: "submitDraftDeck", ...suggestion });
    fireEvent.click(screen.getByRole("button", { name: "Back to my deck" }));
    expect(submitted()).toEqual({ type: "submitDraftDeck", main: [1], lands: [0, 0, 0, 0, 0] });
    expect(screen.queryByRole("button", { name: "Back to my deck" })).toBeNull();
  });

  it("fills in Forge's land suggestion once per click", () => {
    const sent: ClientMessage[] = [];
    const screenFor = (suggestedLands: DraftState["suggestedLands"]) => (
      <LocaleProvider value="en">
        <DraftScreen
          draft={draftState(2, "building", { suggestedLands })}
          sets={null}
          deckResult={null}
          onSend={(m) => void sent.push(m)}
          onLeave={() => {}}
        />
      </LocaleProvider>
    );
    const forest = () => screen.getByRole<HTMLInputElement>("spinbutton", { name: "Forest" }).value;
    // an answer from before this screen was opened (e.g. after a match) changes nothing
    const view = render(screenFor({ lands: [9, 9, 9, 9, 9] }));
    expect(forest()).toBe("0");
    const suggest = screen.getByRole<HTMLButtonElement>("button", { name: "Suggest lands" });
    expect(suggest.disabled).toBe(true); // no cards in the deck yet
    fireEvent.click(screen.getByRole("button", { name: "Grizzly Bears" }));
    fireEvent.click(suggest);
    expect(sent.at(-1)).toEqual({ type: "suggestLands", main: [1] });
    view.rerender(screenFor({ lands: [0, 0, 8, 0, 9] }));
    expect(forest()).toBe("9");
    expect(screen.getByText("Deck (18 cards)")).toBeTruthy();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Forest" }), { target: { value: "7" } });
    expect(forest()).toBe("7");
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

  it("phase 012: sealed has no pick log; the standings show the finished matches", () => {
    const sealed: DraftState = { ...draftState(0, "building"), info: { ...info("building"), format: "sealed" } };
    renderDraft(sealed);
    expect(screen.queryByRole("button", { name: "Download pick log" })).toBeNull();
    expect(screen.getByText("Each match is a single game.")).toBeTruthy();
    const table = within(screen.getByRole("table"));
    const rows = table
      .getAllByRole("row")
      .slice(1)
      .map((r) => r.textContent);
    // Gateway order: Alex 1–0 (2–1), Sam 0–0, AI 2 0–1 (1–2).
    expect(rows).toEqual(["1Alex1–02–1", "2Sam0–00–0", "3AI 20–11–2"]);
    expect(screen.getByText("Alex – AI 2: 2–1")).toBeTruthy();
  });

  it("phase 012: no standings table before the first match", () => {
    const fresh: DraftState = {
      ...draftState(0, "building"),
      info: { ...info("building"), results: [], standings: [] },
    };
    renderDraft(fresh);
    expect(screen.getByText("No match finished yet.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
