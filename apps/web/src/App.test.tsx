import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type GameMode,
  type SeatState,
  type ServerMessage,
} from "@forge-table/protocol";
import { App } from "./App.tsx";
import type { SocketLike } from "./net/useGateway.ts";
import { reloadDeckStats } from "./decks/deckStats.ts";
import { sampleDecks } from "./decks/sampleDecks.ts";
import { DRAFT_TOKEN_KEY, TOKEN_KEY } from "./net/storage.ts";
import type { ProfileApi } from "./profile/api.ts";
import { fixture, requestFixture } from "./test/fixtures.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  sessionStorage.clear();
  localStorage.clear();
  delete window.softCapSplash;
});

class FakeSocket implements SocketLike {
  readyState = 0;
  onopen: SocketLike["onopen"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  onmessage: SocketLike["onmessage"] = null;
  sent: ClientMessage[] = [];
  closed = false;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data) as ClientMessage);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  open() {
    act(() => {
      this.readyState = 1;
      this.onopen?.(new Event("open"));
    });
  }
  receive(message: ServerMessage) {
    act(() => {
      this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(message) }));
    });
  }
  drop() {
    act(() => {
      this.readyState = 3;
      this.onclose?.(new CloseEvent("close"));
    });
  }
  last<T extends ClientMessage["type"]>(type: T): Extract<ClientMessage, { type: T }> | undefined {
    return this.sent.filter((m) => m.type === type).at(-1) as Extract<ClientMessage, { type: T }> | undefined;
  }
}

function setup(profiles?: ProfileApi) {
  const sockets: FakeSocket[] = [];
  const createSocket = (url: string) => {
    const s = new FakeSocket(url);
    sockets.push(s);
    return s;
  };
  render(<App initialLocale="de" createSocket={createSocket} {...(profiles ? { profiles } : {})} />);
  const current = () => sockets.at(-1)!;
  return { sockets, current };
}

const TOKEN = "tok-123";

/** The intro of Soft Cap Games is on the screen until `end` is called. */
function playIntro() {
  let resolve = () => {};
  const done = new Promise<void>((r) => (resolve = r));
  window.softCapSplash = { active: true, done };
  return {
    end: () =>
      act(async () => {
        window.softCapSplash = { active: false, done };
        resolve();
        await done;
      }),
  };
}

function seat(seat: number, name: string | null, extra: Partial<SeatState> = {}): SeatState {
  return {
    seat,
    kind: "human",
    name,
    ready: false,
    connected: name !== null,
    deckOk: false,
    cardBack: "classic",
    background: { style: "plain", motif: "landscape" },
    bracket: null,
    ...extra,
  };
}

/** Clicks "play vs AI" and answers like the gateway until the game state arrives. */
function startVsAi(socket: FakeSocket, mode: GameMode = "constructed") {
  fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
  socket.receive({ type: "joined", roomCode: "P4HN8R", seat: 0, token: TOKEN });
  socket.receive({ type: "deckResult", ok: true, cardCount: 60, text: null });
  socket.receive({
    type: "room",
    spectators: [],
    scenario: null,
    mode,
    puzzle: null,
    code: "P4HN8R",
    phase: "playing",
    seats: [seat(0, "Enrico", { ready: true, deckOk: true }), seat(1, "AI", { kind: "ai", ready: true, deckOk: true })],
  });
  socket.receive(fixture("state"));
}

/** The gateway starts a drafted match: joined, room (playing), state. */
function startMatch(socket: FakeSocket) {
  socket.receive({ type: "joined", roomCode: "P4HN8R", seat: 0, token: TOKEN });
  socket.receive({
    type: "room",
    spectators: [],
    scenario: null,
    mode: "constructed",
    puzzle: null,
    code: "P4HN8R",
    phase: "playing",
    seats: [
      seat(0, "Enrico", { ready: true, deckOk: true }),
      seat(1, "AI 1", { kind: "ai", ready: true, deckOk: true }),
    ],
  });
  socket.receive(fixture("state"));
}

/** The room of startMatch once the gateway could not start its game. */
function finishedRoom(): Extract<ServerMessage, { type: "room" }> {
  return {
    type: "room",
    spectators: [],
    scenario: null,
    mode: "constructed",
    puzzle: null,
    code: "P4HN8R",
    phase: "finished",
    seats: [
      seat(0, "Enrico", { ready: true, deckOk: true }),
      seat(1, "AI 1", { kind: "ai", ready: true, deckOk: true }),
    ],
  };
}

describe("App", () => {
  it("counts a finished game for its deck and shows it on the start page and in the statistics (phase 071)", () => {
    reloadDeckStats();
    const { current } = setup();
    const socket = current();
    socket.open();
    startVsAi(socket);
    const { state } = fixture("state");
    const me = state.players.find((p) => p.id === state.youId)!.name;
    socket.receive({ type: "gameOver", winner: me, match: null });
    socket.receive({ type: "gameOver", winner: me, match: null }); // sent again after a reconnect
    fireEvent.click(screen.getByRole("button", { name: "Neue Partie" }));
    expect(screen.getByTitle("1 Siege, 0 Niederlagen, 0 Remis").textContent).toBe("1 : 0");

    fireEvent.click(screen.getByRole("button", { name: "Decks verwalten" }));
    fireEvent.click(screen.getByRole("button", { name: "Statistik" }));
    const dialog = screen.getByRole("dialog", { name: "Statistik" });
    expect(within(dialog).getByText("Beispieldeck")).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "Zurücksetzen" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Wirklich zurücksetzen" }));
    expect(within(dialog).getByText("Noch keine Spiele")).toBeDefined();
  });

  it("does not count a Momir Basic game for the deck chosen before (phase 073)", () => {
    reloadDeckStats();
    const { current } = setup();
    const socket = current();
    socket.open();
    startVsAi(socket, "momirBasic");
    socket.receive({ type: "gameOver", winner: null, match: null });
    fireEvent.click(screen.getByRole("button", { name: "Neue Partie" }));
    fireEvent.click(screen.getByRole("button", { name: "Decks verwalten" }));
    fireEvent.click(screen.getByRole("button", { name: "Statistik" }));
    expect(screen.getByText("Noch keine Spiele")).toBeDefined();
  });

  it("draft replay: opens a pick log file, shows Forge's replay, and closes it", async () => {
    const { current } = setup();
    current().open();
    const input = screen.getByLabelText("Pick-Log-Datei (.json)");
    const log = fixture("draftLog").log;
    const file = (text: string) => ({ text: () => Promise.resolve(text) });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file("kein Log")] } });
      await Promise.resolve();
    });
    expect(screen.getByRole("alert").textContent).toContain("kein Pick-Log");
    expect(current().last("replayDraft")).toBeUndefined();

    await act(async () => {
      fireEvent.change(input, { target: { files: [file(JSON.stringify(log, null, 2))] } });
      await Promise.resolve();
    });
    expect(current().last("replayDraft")).toEqual({ type: "replayDraft", log });
    expect(screen.getByText("Forge spielt den Draft nach …")).toBeDefined();
    current().receive(fixture("draftReplay"));
    expect(screen.getByRole("heading", { name: "Draft-Replay: Foundations (FDN)" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Replay schließen" }));
    expect(screen.getByLabelText("Pick-Log-Datei (.json)")).toBeDefined();
  });

  it("connects to the default gateway URL and shows the status", () => {
    const { current } = setup();
    // Default: /ws on the page's own host (jsdom serves the page from http://localhost:3000).
    expect(current().url).toBe(`ws://${window.location.host}/ws`);
    expect(screen.getByRole("status").textContent).toBe("Verbinde mit dem Gateway …");
    current().open();
    expect(screen.getByRole("status").textContent).toBe("Verbunden");
  });

  it("vs AI: createRoom, then the deck, then ready – and the token is kept for this tab", () => {
    const { current } = setup();
    const play = screen.getByRole<HTMLButtonElement>("button", { name: "Gegen KI spielen" });
    expect(play.disabled).toBe(true);
    current().open();
    fireEvent.change(screen.getByLabelText("Dein Name"), { target: { value: "Enrico" } });
    expect(screen.getByLabelText<HTMLTextAreaElement>("Dein Deck (Textliste)").value).toContain(
      "4 Chandra, Torch of Defiance",
    );
    fireEvent.click(play);
    expect(current().last("createRoom")).toEqual({
      type: "createRoom",
      playerName: "Enrico",
      opponent: "ai",
      aiDeck: null,
      aiLevel: "normal",
      mode: "constructed",
      seats: null,
    });
    expect(screen.getByText("Partie wird gestartet …")).toBeDefined();

    current().receive({ type: "joined", roomCode: "P4HN8R", seat: 0, token: TOKEN });
    expect(sessionStorage.getItem(TOKEN_KEY)).toBe(TOKEN);
    expect(current().last("setDeck")?.deck).toContain("4 Chandra, Torch of Defiance");
    current().receive({ type: "deckResult", ok: true, cardCount: 60, text: null });
    expect(current().last("setReady")).toEqual({ type: "setReady", ready: true });
    expect(localStorage.getItem("forge-table.deck")).toContain("4 Chandra, Torch of Defiance");
  });

  it("vs AI: sends the chosen level and keeps it for the next visit", () => {
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Spielstärke der KI"), { target: { value: "hardest" } });
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")?.aiLevel).toBe("hardest");
    cleanup();
    setup();
    expect(screen.getByLabelText<HTMLSelectElement>("Spielstärke der KI").value).toBe("hardest");
  });

  it("vs AI with a random deck: sends one of the sample decks without naming it", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.999);
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Die KI spielt"), { target: { value: "random" } });
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    random.mockRestore();
    expect(current().last("createRoom")?.aiDeck).toBe(sampleDecks.at(-1)?.text);
  });

  it("Commander (phase 039): only Commander decks, the room asks for Commander, the gateway picks the AI deck", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("radio", { name: "Commander" }));
    // No sample deck is a Commander deck, and the random sample deck is not offered.
    expect(screen.queryByRole("group", { name: "Beispieldecks" })).toBeNull();
    expect(screen.queryByRole("option", { name: "ein zufälliges Beispieldeck" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fertige Decks…" }));
    current().receive(fixture("precons"));
    expect(screen.getByText("Decks: 1")).toBeDefined();
    expect(screen.getByRole("button", { name: /^Elven Empire/ })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }));
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")).toMatchObject({ opponent: "ai", aiDeck: null, mode: "commander" });
  });

  it("keeps the game mode while the page is open and starts with Constructed after a reload", () => {
    const first = setup();
    first.current().open();
    const mode = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
    fireEvent.click(mode("Commander"));
    fireEvent.click(screen.getByRole("button", { name: "Decks verwalten" }));
    expect(screen.queryByRole("radio", { name: "Commander" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Zurück zum Start" }));
    expect(mode("Commander").checked).toBe(true);
    cleanup();
    setup().current().open();
    expect(mode("Constructed").checked).toBe(true);
  });

  it("Brawl (phase 040): only decks Forge finds legal in Brawl, the room asks for Brawl, the gateway builds the AI deck", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("radio", { name: "Brawl" }));
    expect(screen.getByText(/25 Leben/)).toBeDefined();
    expect(screen.queryByRole("group", { name: "Beispieldecks" })).toBeNull();
    expect(screen.queryByRole("option", { name: "ein zufälliges Beispieldeck" })).toBeNull();
    // The fixture's commander precon is legal only in Commander, so Forge's decks dialog has nothing for Brawl.
    fireEvent.click(screen.getByRole("button", { name: "Fertige Decks…" }));
    current().receive(fixture("precons"));
    expect(screen.queryByRole("button", { name: /^Elven Empire/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }));
    expect(screen.getByText("Ein Deck, das Forge um einen zufälligen Brawl-Commander baut.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")).toMatchObject({ opponent: "ai", aiDeck: null, mode: "brawl" });
  });

  it("Oathbreaker (phase 043): the room asks for Oathbreaker, the gateway builds the AI deck", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("radio", { name: "Oathbreaker" }));
    expect(screen.getByText(/20 Leben/)).toBeDefined();
    expect(screen.queryByRole("group", { name: "Beispieldecks" })).toBeNull();
    expect(
      screen.getByText("Ein Deck, das Forge um einen zufälligen Oathbreaker samt Signature Spell baut."),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")).toMatchObject({ opponent: "ai", aiDeck: null, mode: "oathbreaker" });
  });

  it("Tiny Leaders (phase 043): the room asks for Tiny Leaders, the gateway builds the AI deck", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("radio", { name: "Tiny Leaders" }));
    expect(screen.getByText(/Manabetrag 3 oder weniger/)).toBeDefined();
    expect(screen.getByText("Ein Deck, das Forge um einen zufälligen Tiny-Leaders-Commander baut.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")).toMatchObject({ opponent: "ai", aiDeck: null, mode: "tinyLeaders" });
  });

  it("Momir Basic (phase 073): no deck to choose for you or the AI, up to four players", () => {
    const { current } = setup();
    current().open();
    // A choice of another mode must not reach the room.
    fireEvent.change(screen.getByLabelText("Die KI spielt"), { target: { value: "own" } });
    fireEvent.click(screen.getByRole("radio", { name: "Momir Basic" }));
    expect(screen.getByText("Forge baut das Deck: 60 Standardländer, 12 von jeder Sorte.")).toBeDefined();
    expect(screen.queryByLabelText("Die KI spielt")).toBeNull();
    fireEvent.change(screen.getByLabelText("Spieler"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")).toMatchObject({ opponent: "ai", aiDeck: null, mode: "momirBasic", seats: 3 });
  });

  it("vs AI with a chosen deck: sends the text from the AI deck field", () => {
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Die KI spielt"), { target: { value: "own" } });
    fireEvent.change(screen.getByLabelText("KI-Deck (Textliste)"), { target: { value: "60 Island" } });
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    expect(current().last("createRoom")?.aiDeck).toBe("60 Island");
  });

  it("vs AI with a random Forge deck: draws one legal in the chosen format and sends its text", () => {
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Die KI spielt"), { target: { value: "randomPrecon" } });
    expect(current().last("getPrecons")).toEqual({ type: "getPrecons" });
    expect(current().last("getDeckFormats")).toEqual({ type: "getDeckFormats" });
    const play = screen.getByRole<HTMLButtonElement>("button", { name: "Gegen KI spielen" });
    expect(play.disabled).toBe(true);
    current().receive(fixture("precons"));
    current().receive(fixture("deckFormats"));
    fireEvent.change(screen.getByLabelText("Legal in"), { target: { value: "Modern" } });
    expect(screen.getByText(/aus 1 fertigen Decks/)).toBeDefined();
    fireEvent.click(play);
    expect(current().last("getPreconDeck")).toEqual({ type: "getPreconDeck", id: "quest:Grave Power" });
    expect(current().last("createRoom")).toBeUndefined();
    current().receive(fixture("preconDeck"));
    expect(current().last("createRoom")?.aiDeck).toBe(fixture("preconDeck").deck);
  });

  it("your deck from Forge's decks: search, pick, and the text fills the deck field", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("button", { name: "Fertige Decks…" }));
    expect(current().last("getPrecons")).toEqual({ type: "getPrecons" });
    expect(screen.getByText("Fertige Decks werden geladen …")).toBeDefined();
    current().receive(fixture("precons"));
    // Constructed: the Commander deck of the list is not offered (phase 039).
    expect(screen.getByText("Decks: 2")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Fertige Decks durchsuchen"), { target: { value: "dark ascension" } });
    expect(screen.getByText("Decks: 1")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /^Grave Power/ }));
    expect(screen.getByText(/reap the rewards/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Dieses Deck spielen" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    current().receive(fixture("preconDeck"));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Dein Deck (Textliste)").value).toBe(fixture("preconDeck").deck);
  });

  it("plays through: state → request → reply → gameOver → new game leaves the room", () => {
    const { current, sockets } = setup();
    current().open();
    startVsAi(current());
    expect(screen.getByText("Zug 3")).toBeDefined();

    const { requestId, request } = requestFixture("confirm");
    current().receive({ type: "request", requestId, request });
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    expect(current().sent.at(-1)).toEqual({ type: "reply", requestId, value: { kind: "confirm", yes: true } });
    expect(screen.queryByRole("dialog")).toBeNull();

    // invalid reply reopens the dialog with a hint
    current().receive({ type: "error", code: "invalid_reply", text: "kaputt" });
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByRole("alert").textContent).toContain("kaputt");
    current().receive({ type: "requestCancelled", requestId });
    expect(screen.queryByRole("dialog")).toBeNull();

    current().receive(fixture("gameOver"));
    expect(screen.getByText("AI hat gewonnen.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Neue Partie" }));
    expect(current().last("leaveRoom")).toEqual({ type: "leaveRoom" });
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(sockets).toHaveLength(1); // same connection, new room next time
    expect(screen.getByRole("button", { name: "Gegen KI spielen" })).toBeDefined();
  });

  it("friends: the lobby shows the code, waits for a friend, and sends ready once the deck is accepted", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("button", { name: "Raum erstellen" }));
    expect(current().last("createRoom")?.opponent).toBe("human");
    current().receive({ type: "joined", roomCode: "K7QX2M", seat: 0, token: TOKEN });
    current().receive({
      type: "room",
      spectators: [],
      scenario: null,
      code: "K7QX2M",
      phase: "lobby",
      seats: [seat(0, "Alex"), seat(1, null)],
      mode: "constructed",
      puzzle: null,
    });

    expect(screen.getByLabelText("Einladungscode").textContent).toBe("K7QX2M");
    expect(screen.getByText("Freier Platz – wartet auf einen Freund …")).toBeDefined();
    const ready = screen.getByRole<HTMLButtonElement>("button", { name: "Bereit" });
    expect(ready.disabled).toBe(true);
    expect(current().last("setReady")).toBeUndefined(); // no auto-ready with friends

    current().receive({ type: "deckResult", ok: false, cardCount: 0, text: "Unknown cards: Lightnig Bolt" });
    expect(screen.getByRole("alert").textContent).toContain("Lightnig Bolt");

    current().receive({ type: "deckResult", ok: true, cardCount: 60, text: null });
    current().receive({
      type: "room",
      spectators: [],
      scenario: null,
      mode: "constructed",
      puzzle: null,
      code: "K7QX2M",
      phase: "lobby",
      seats: [seat(0, "Alex", { deckOk: true }), seat(1, "Sam")],
    });
    expect(screen.getByText("Deck angenommen (60 Karten).")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Bereit" }));
    expect(current().last("setReady")).toEqual({ type: "setReady", ready: true });
  });

  it("join with a code: upper case, six characters", () => {
    const { current } = setup();
    current().open();
    const join = screen.getByRole<HTMLButtonElement>("button", { name: "Beitreten" });
    expect(join.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Einladungscode"), { target: { value: "k7qx2m" } });
    fireEvent.click(join);
    expect(current().last("joinRoom")).toMatchObject({ type: "joinRoom", code: "K7QX2M" });
  });

  it("a wrong code returns to the start page with a notice", () => {
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Einladungscode"), { target: { value: "ZZZZZZ" } });
    fireEvent.click(screen.getByRole("button", { name: "Beitreten" }));
    current().receive({ type: "error", code: "room_not_found", text: "No free seat in a room with this code." });
    expect(screen.getByRole("alert").textContent).toContain("No free seat");
    expect(screen.getByRole("button", { name: "Beitreten" })).toBeDefined();
  });

  it("a dropped connection resumes the seat with the token; the game stays on screen", () => {
    vi.useFakeTimers();
    const { current, sockets } = setup();
    current().open();
    startVsAi(current());
    current().drop();
    expect(screen.getByText("Zug 3")).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(sockets).toHaveLength(2);
    current().open();
    expect(current().sent[0]).toEqual({ type: "resume", token: TOKEN });
    expect(screen.queryByText("Verbindung verloren")).toBeNull();
  });

  it("a stored token is resumed right after loading the page", () => {
    sessionStorage.setItem(TOKEN_KEY, TOKEN);
    const { current } = setup();
    current().open();
    expect(current().sent[0]).toEqual({ type: "resume", token: TOKEN });
  });

  it("intro: a stored seat is taken back only when it is over, and only once", async () => {
    vi.useFakeTimers();
    sessionStorage.setItem(TOKEN_KEY, TOKEN);
    const intro = playIntro();
    const { sockets, current } = setup();
    current().open();
    expect(current().last("resume")).toBeUndefined();
    // The connection drops meanwhile and comes back.
    current().drop();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(sockets).toHaveLength(2);
    current().open();
    expect(current().last("resume")).toBeUndefined();
    await intro.end();
    expect(current().sent.filter((m) => m.type === "resume")).toEqual([{ type: "resume", token: TOKEN }]);
  });

  it("intro: a test scenario starts only when it is over", async () => {
    const intro = playIntro();
    const { current } = setup();
    current().open();
    const scenario = { name: "block", goal: "Declaring blockers.", steps: [], expect: null };
    current().receive({ type: "welcome", protocolVersion: PROTOCOL_VERSION, scenario, scenarios: false });
    expect(current().last("startScenario")).toBeUndefined();
    await intro.end();
    expect(current().last("startScenario")).toBeDefined();
  });

  it("seat opened in another window: dialog, token forgotten", () => {
    const { current } = setup();
    current().open();
    startVsAi(current());
    current().receive({ type: "error", code: "replaced", text: "" });
    expect(screen.getByText("Dieser Platz wurde in einem anderen Fenster geöffnet. Spiel dort weiter.")).toBeDefined();
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("shows when the opponent lost the connection", () => {
    const { current } = setup();
    current().open();
    startVsAi(current());
    current().receive({
      type: "room",
      spectators: [],
      scenario: null,
      mode: "constructed",
      puzzle: null,
      code: "P4HN8R",
      phase: "playing",
      seats: [
        seat(0, "Enrico", { ready: true, deckOk: true }),
        seat(1, "Sam", { ready: true, deckOk: true, connected: false }),
      ],
    });
    expect(screen.getByText("Sam hat die Verbindung verloren. Die Partie wartet kurz auf die Rückkehr.")).toBeDefined();
  });

  it("card backs (phase 045): sends ours once seated, and each player's hidden cards show their own", () => {
    localStorage.setItem("forge-table.cardBack", "stars");
    const { current } = setup();
    current().open();
    startVsAi(current());
    expect(current().last("setCardBack")).toEqual({ type: "setCardBack", cardBack: "stars" });
    current().receive({
      type: "room",
      spectators: [],
      scenario: null,
      mode: "constructed",
      puzzle: null,
      code: "P4HN8R",
      phase: "playing",
      seats: [
        seat(0, "Enrico", { ready: true, deckOk: true, cardBack: "stars" }),
        seat(1, "AI", { kind: "ai", ready: true, deckOk: true, cardBack: "woodblock" }),
      ],
    });
    const backs = (selector: string) =>
      [...document.querySelectorAll(`${selector} .card__back`)].map((b) => b.className.replace("card__back ", ""));
    expect(new Set(backs(".player-area--you .zone-pile"))).toEqual(new Set(["card__back--stars"]));
    expect(new Set(backs(".hand--others"))).toEqual(new Set(["card__back--woodblock"]));
    // Changed in the settings: sent again at once.
    fireEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    fireEvent.click(screen.getByRole("tab", { name: "Kartenrücken" }));
    fireEvent.click(screen.getByRole("radio", { name: "Einfarbig" }));
    expect(current().last("setCardBack")).toEqual({ type: "setCardBack", cardBack: "plain" });
    expect(localStorage.getItem("forge-table.cardBack")).toBe("plain");
    // Colour, symbol and frame (phase 063) travel in the same id and show at the table at once.
    const pick = (group: string, name: string) =>
      fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("radio", { name }));
    pick("Farbe", "Mein Deck");
    pick("Symbol", "Initiale");
    pick("Rahmen", "Gold");
    expect(current().last("setCardBack")).toEqual({ type: "setCardBack", cardBack: "plain--deck--name--gold" });
    const own = document.querySelector(".player-area--you .zone-pile .card-back")!;
    expect(own.className).toBe("card-back card-back--tinted card-back--edged card-back--symbol card-back--gold");
    expect(own.querySelector("text")?.textContent).toMatch(/^[A-Z]$/);
  });

  it("concede asks for confirmation first", () => {
    const { current } = setup();
    current().open();
    startVsAi(current());
    fireEvent.click(screen.getByRole("button", { name: "Aufgeben" }));
    expect(current().sent.some((m) => m.type === "action" && m.action.kind === "concede")).toBe(false);
    fireEvent.click(screen.getAllByRole("button", { name: "Aufgeben" }).at(-1)!);
    expect(current().sent.at(-1)).toEqual({ type: "action", action: { kind: "concede" } });
  });

  it("offer a draw; the other player's offer asks for an answer; a declined own offer is reported (phase 048)", () => {
    const { current } = setup();
    current().open();
    startVsAi(current());
    fireEvent.click(screen.getByRole("button", { name: "Remis anbieten" }));
    expect(current().sent.at(-1)).toEqual({ type: "action", action: { kind: "offerDraw" } });
    current().receive({ type: "drawOffer", offererId: 1, votes: [{ playerId: 2, vote: "pending" }], result: null });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Remis angeboten" }).disabled).toBe(true);
    current().receive({
      type: "drawOffer",
      offererId: 1,
      votes: [{ playerId: 2, vote: "declined" }],
      result: "declined",
    });
    expect(screen.getByText("Dein Remis-Angebot wurde abgelehnt.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Remis anbieten" }).disabled).toBe(false);

    current().receive({ type: "drawOffer", offererId: 2, votes: [{ playerId: 1, vote: "pending" }], result: null });
    const dialog = screen.getByRole("dialog", { name: "Remis angeboten" });
    expect(dialog.textContent).toContain("AI bietet ein Remis an");
    fireEvent.click(screen.getByRole("button", { name: "Remis annehmen" }));
    expect(current().sent.at(-1)).toEqual({ type: "action", action: { kind: "answerDraw", accept: true } });
    current().receive({
      type: "drawOffer",
      offererId: 2,
      votes: [{ playerId: 1, vote: "accepted" }],
      result: "accepted",
    });
    expect(screen.queryByRole("dialog", { name: "Remis angeboten" })).toBeNull();
  });

  it("gateway errors appear as notices", () => {
    const { current } = setup();
    current().open();
    current().receive(fixture("error"));
    expect(screen.getByRole("alert").textContent).toContain("Unknown message type.");
  });

  it("language switch changes the texts", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    fireEvent.click(screen.getByRole("tab", { name: "Allgemein" }));
    fireEvent.change(screen.getByLabelText("Sprache"), { target: { value: "en" } });
    expect(screen.getByRole("button", { name: "Play vs AI" })).toBeDefined();
  });

  it("draft: open a draft, keep its token, play a drafted match and come back to the draft", () => {
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Dein Name"), { target: { value: "Enrico" } });
    fireEvent.click(screen.getByRole("button", { name: "Draft eröffnen" }));
    expect(current().last("createDraft")).toEqual({
      type: "createDraft",
      playerName: "Enrico",
      format: null,
      bestOf: null,
      setCode: null,
      seed: null,
      seats: null,
      setMode: null,
      setCodes: null,
    });
    expect(screen.getByText("Draft wird geöffnet …")).toBeDefined();
    current().receive({ type: "draftJoined", code: "D3KQ7P", seat: 0, token: "draft-tok" });
    expect(sessionStorage.getItem(DRAFT_TOKEN_KEY)).toBe("draft-tok");
    const lobby = { ...fixture("draft"), phase: "lobby" as const };
    current().receive(lobby);
    expect(screen.getByText("Draft-Lobby")).toBeDefined();
    expect(current().last("getDraftSets")).toEqual({ type: "getDraftSets" });

    // A drafted match: the usual room messages; afterwards back to the draft.
    startMatch(current());
    expect(screen.queryByText("Draft-Lobby")).toBeNull();
    current().receive({ type: "gameOver", winner: "Enrico", match: null });
    fireEvent.click(screen.getByRole("button", { name: "Zurück zum Draft" }));
    expect(current().last("leaveRoom")).toEqual({ type: "leaveRoom" });
    expect(screen.getByText("Draft-Lobby")).toBeDefined();
    expect(sessionStorage.getItem(DRAFT_TOKEN_KEY)).toBe("draft-tok");
  });

  it("a game that could not start: says so instead of waiting, and leaves the room", () => {
    const { current } = setup();
    current().open();
    startMatch(current());
    current().receive(finishedRoom());
    current().receive({ type: "error", code: "start_failed", text: "The game could not be started." });
    expect(screen.getByText("Das Spiel konnte nicht gestartet werden")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Raum verlassen" }));
    expect(current().last("leaveRoom")).toEqual({ type: "leaveRoom" });
    expect(screen.getByRole("button", { name: "Raum erstellen" })).toBeDefined();
  });

  it("a drafted match that could not start leads back to the draft", () => {
    const { current } = setup();
    current().open();
    current().receive({ type: "draftJoined", code: "D3KQ7P", seat: 0, token: "draft-tok" });
    current().receive({ ...fixture("draft"), phase: "lobby" as const });
    startMatch(current());
    current().receive(finishedRoom());
    current().receive({ type: "error", code: "start_failed", text: "The game could not be started." });
    fireEvent.click(screen.getByRole("button", { name: "Zurück zum Draft" }));
    expect(current().last("leaveRoom")).toEqual({ type: "leaveRoom" });
    expect(screen.getByText("Draft-Lobby")).toBeDefined();
  });

  it("puzzle: choose one of Forge's puzzles, play it, count a win as solved and try again (phase 053)", () => {
    const { current } = setup();
    current().open();
    fireEvent.change(screen.getByLabelText("Dein Name"), { target: { value: "Enrico" } });
    fireEvent.click(screen.getByRole("button", { name: "Puzzle wählen …" }));
    expect(current().last("getPuzzles")).toEqual({ type: "getPuzzles" });
    expect(screen.getByText("Forges Puzzles werden geladen …")).toBeDefined();
    current().receive(fixture("puzzles"));
    expect(screen.getByText("2 Puzzles · 0 in diesem Browser gelöst")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Dead Man's Hand #01/ }));
    expect(screen.getByText(/play Broodstar before the end of your turn/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Puzzle starten" }));
    expect(current().last("startPuzzle")).toEqual({ type: "startPuzzle", playerName: "Enrico", puzzleId: "INQ01" });
    expect(current().last("setDeck")).toBeUndefined();

    const puzzle = fixture("puzzles").puzzles[0]!;
    current().receive({ type: "joined", roomCode: "Q2W3E4", seat: 0, token: TOKEN });
    current().receive({
      type: "room",
      mode: "constructed",
      puzzle,
      spectators: [],
      scenario: null,
      code: "Q2W3E4",
      phase: "playing",
      seats: [
        seat(0, "Enrico", { ready: true, deckOk: true }),
        seat(1, "Puzzle (AI)", { kind: "ai", ready: true, deckOk: true }),
      ],
    });
    const state = fixture("state");
    current().receive(state);
    expect(screen.getByText("Puzzle: Die genannte bleibende Karte ins Spiel bringen (Zug 1)")).toBeDefined();

    const me = state.state.players.find((p) => p.id === state.state.youId)!;
    current().receive({ type: "gameOver", winner: me.name, match: null });
    expect(JSON.parse(localStorage.getItem("forge-table.solvedPuzzles") ?? "[]")).toEqual(["INQ01"]);
    fireEvent.click(screen.getByRole("button", { name: "Noch einmal" }));
    expect(current().last("leaveRoom")).toEqual({ type: "leaveRoom" });
    expect(current().last("startPuzzle")).toEqual({ type: "startPuzzle", playerName: me.name, puzzleId: "INQ01" });
    expect(current().sent.at(-1)?.type).toBe("startPuzzle");
  });

  it("tutorial (phase 080): starts Forge's practice game, tours the table, hides and shows the notes, says what is next", () => {
    localStorage.setItem("forge-table.phaseStops", JSON.stringify({ ownTurn: [], opponentTurn: ["END_OF_TURN"] }));
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("button", { name: "Tutorial starten" }));
    expect(current().last("startPuzzle")).toEqual({
      type: "startPuzzle",
      playerName: "Spieler",
      puzzleId: "HowToPlay",
    });
    current().receive({ type: "joined", roomCode: "Q2W3E4", seat: 0, token: TOKEN });
    current().receive({
      type: "room",
      mode: "constructed",
      puzzle: { id: "HowToPlay", name: "How to Play", difficulty: "Common", goal: "Win", turns: 12, description: null },
      spectators: [],
      scenario: null,
      code: "Q2W3E4",
      phase: "playing",
      seats: [
        seat(0, "Spieler", { ready: true, deckOk: true }),
        seat(1, "Tutorial (AI)", { kind: "ai", ready: true, deckOk: true }),
      ],
    });
    const state = fixture("state").state;
    current().receive({ type: "state", state: { ...state, turn: 1 } });
    expect(screen.queryByText(/^Puzzle:/)).toBeNull();

    // The default stops, whatever this browser remembers; and it goes on remembering its own.
    expect(current().last("action")).toEqual({
      type: "action",
      action: { kind: "setPhaseStops", ownTurn: ["MAIN1", "MAIN2"], opponentTurn: [] },
    });
    expect(localStorage.getItem("forge-table.phaseStops")).toContain("END_OF_TURN");

    const notes = () => screen.queryByRole("complementary", { name: "Tutorial" });
    expect(notes()?.textContent).toContain("Du und dein Gegner");
    fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
    expect(notes()?.textContent).toContain("Deine Hand");
    fireEvent.click(screen.getByRole("button", { name: "Hinweise ausblenden" }));
    expect(notes()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tutorial" }));
    expect(notes()).not.toBeNull();

    const me = state.players.find((p) => p.id === state.youId)!;
    current().receive({ type: "gameOver", winner: me.name, match: null });
    expect(notes()).toBeNull();
    expect(screen.getByText(/Probier als Nächstes eine Partie gegen die KI/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Neue Partie" }));
    expect(screen.getByText(/Du hast das Übungsspiel schon gewonnen/)).toBeDefined();
  });

  it("test scenario (phase 059): starts at once, shows its guide at the table, and again from the start page", () => {
    vi.useFakeTimers();
    localStorage.setItem("forge-table.playerName", "Enrico");
    const { current } = setup();
    current().open();
    const scenario = {
      name: "try-combat-trample",
      goal: "Trample damage.",
      steps: ["Attack.", "Split the damage."],
      expect: "The rest goes to the AI.",
    };
    current().receive({ type: "welcome", protocolVersion: PROTOCOL_VERSION, scenario, scenarios: false });
    expect(current().last("startScenario")).toEqual({ type: "startScenario", playerName: "Enrico", scenario: null });
    current().receive({ type: "joined", roomCode: "Q2W3E4", seat: 0, token: TOKEN });
    current().receive({
      type: "room",
      mode: "constructed",
      puzzle: null,
      spectators: [],
      scenario,
      code: "Q2W3E4",
      phase: "playing",
      seats: [
        seat(0, "Enrico", { ready: true, deckOk: true }),
        seat(1, "Scenario (AI)", { kind: "ai", ready: true, deckOk: true }),
      ],
    });
    current().receive(fixture("state"));
    const guide = screen.getByRole("complementary", { name: "Scenario: Kampf · Trample" });
    expect(guide.textContent).toContain("Split the damage.");
    expect(guide.textContent).toContain("The rest goes to the AI.");
    fireEvent.click(screen.getByRole("button", { name: "Szenario-Hinweise schließen" }));
    expect(screen.queryByRole("complementary", { name: "Scenario: Kampf · Trample" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Szenario" }));
    expect(screen.getByRole("complementary", { name: "Scenario: Kampf · Trample" })).toBeDefined();

    // A reconnect resumes the seat and does not start a second scenario.
    current().drop();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    current().open();
    expect(current().sent[0]).toEqual({ type: "resume", token: TOKEN });
    current().receive({ type: "welcome", protocolVersion: PROTOCOL_VERSION, scenario, scenarios: false });
    expect(current().last("startScenario")).toBeUndefined();
  });

  it("test scenario (phase 059): a resumed seat wins over the start; the start page offers it again", () => {
    sessionStorage.setItem(TOKEN_KEY, TOKEN);
    const { current } = setup();
    current().open();
    const scenario = { name: "block", goal: "Declaring blockers.", steps: [], expect: null };
    current().receive({ type: "welcome", protocolVersion: PROTOCOL_VERSION, scenario, scenarios: false });
    expect(current().last("startScenario")).toBeUndefined();
    current().receive({ type: "error", code: "invalid_token", text: "gone" });
    fireEvent.change(screen.getByLabelText("Dein Name"), { target: { value: "Kim" } });
    fireEvent.click(screen.getByRole("button", { name: "Szenario starten" }));
    expect(current().last("startScenario")).toEqual({ type: "startScenario", playerName: "Kim", scenario: null });
  });

  it("test scenarios (phase 066): choose one from the list, another one at the table, and try it again", () => {
    const { current } = setup();
    current().open();
    current().receive({ type: "welcome", protocolVersion: PROTOCOL_VERSION, scenario: null, scenarios: false });
    expect(screen.queryByRole("heading", { name: "Test-Szenarien" })).toBeNull(); // never when hosting
    expect(current().last("getScenarios")).toBeUndefined();
    current().receive({ type: "welcome", protocolVersion: PROTOCOL_VERSION, scenario: null, scenarios: true });
    expect(current().last("startScenario")).toBeUndefined();
    // The start page shows the list in its last tile, across the whole width, and asks for it at once.
    expect(current().last("getScenarios")).toEqual({ type: "getScenarios" });
    expect(screen.getByRole("heading", { name: "Test-Szenarien" })).toBeDefined();
    fireEvent.change(screen.getByLabelText("Dein Name"), { target: { value: "Kim" } });
    expect(screen.getByText("Szenarien werden geladen …")).toBeDefined();
    const list = fixture("scenarios");
    current().receive(list);
    fireEvent.change(screen.getByLabelText("Szenarien durchsuchen"), { target: { value: "chapter saga" } });
    expect(screen.queryByText("Block")).toBeNull();
    // Searching opens every group; the row shows the name without its group, under the group heading.
    expect(screen.getByRole("button", { name: /^Bleibende Karten/, expanded: true })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /^Saga/, expanded: false }));
    expect(screen.getByText("Cast it.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Saga starten" }));
    expect(current().last("startScenario")).toEqual({
      type: "startScenario",
      playerName: "Kim",
      scenario: "try-permanent-saga",
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    const state = fixture("state");
    const me = state.state.players.find((p) => p.id === state.state.youId)!;
    const play = (scenario: (typeof list.scenarios)[number]) => {
      current().receive({ type: "joined", roomCode: "Q2W3E4", seat: 0, token: TOKEN });
      current().receive({
        type: "room",
        mode: "constructed",
        puzzle: null,
        spectators: [],
        scenario,
        code: "Q2W3E4",
        phase: "playing",
        seats: [
          seat(0, me.name, { ready: true, deckOk: true }),
          seat(1, "Scenario (AI)", { kind: "ai", ready: true, deckOk: true }),
        ],
      });
      current().receive(state);
    };
    play(list.scenarios[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Anderes Szenario …" }));
    // Without a search the groups start closed; the gateway tests' boards have none and stand under "Weitere".
    expect(screen.queryByRole("button", { name: "Block starten" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Weitere/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: "Block starten" }));
    expect(current().sent.slice(-2)).toEqual([
      { type: "leaveRoom" },
      { type: "startScenario", playerName: me.name, scenario: "block" },
    ]);

    play(list.scenarios[1]!);
    expect(screen.getByRole("complementary", { name: "Scenario: Block" })).toBeDefined();
    current().receive({ type: "gameOver", winner: me.name, match: null });
    fireEvent.click(screen.getByRole("button", { name: "Noch einmal" }));
    expect(current().sent.slice(-2)).toEqual([
      { type: "leaveRoom" },
      { type: "startScenario", playerName: me.name, scenario: "block" },
    ]);
  });

  it("a stored draft token is resumed after loading the page; leaving forgets it", () => {
    sessionStorage.setItem(DRAFT_TOKEN_KEY, "draft-tok");
    const { current } = setup();
    current().open();
    expect(current().last("resumeDraft")).toEqual({ type: "resumeDraft", token: "draft-tok" });
    current().receive({ type: "draftJoined", code: "D3KQ7P", seat: 0, token: "draft-tok" });
    current().receive({ ...fixture("draft"), phase: "lobby" as const });
    fireEvent.click(screen.getByRole("button", { name: "Draft verlassen" }));
    expect(current().last("leaveDraft")).toEqual({ type: "leaveDraft" });
    expect(sessionStorage.getItem(DRAFT_TOKEN_KEY)).toBeNull();
    expect(screen.getByRole("button", { name: "Draft eröffnen" })).toBeDefined();
  });

  it("pings every 15 s and retries after a drop", () => {
    vi.useFakeTimers();
    const { current, sockets } = setup();
    current().open();
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    // The start page also asks Forge about the deck in the deck field (phase 038).
    expect(current().sent.filter((m) => m.type !== "checkDeckFormats")).toEqual([{ type: "ping" }]);
    current().drop();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(sockets).toHaveLength(2);
  });
});

describe("personal code (phase 065)", () => {
  it("a new address: the start page leads to the code, and settings, name and decks are back at once", async () => {
    const deck = { id: "d1", name: "Mein Deck", text: "60 Island", format: null, updatedAt: 1 };
    const data = {
      "forge-table.locale": "en",
      "forge-table.playerName": "Enrico",
      "forge-table.decks": JSON.stringify([deck]),
    };
    const { current } = setup({
      create: () => Promise.reject(new Error("not used")),
      load: () => Promise.resolve({ revision: 3, data }),
      save: () => Promise.resolve(null),
    });
    current().open();
    fireEvent.click(screen.getByRole("button", { name: /mit deinem Code laden/ }));
    fireEvent.change(screen.getByLabelText("Ich habe schon einen Code"), {
      target: { value: "Enrico-K7QM-3XPD-9RTV" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Laden" }));
    expect(await screen.findByText("Settings and decks are saved.")).toBeTruthy();
    expect(screen.getByText("Enrico-K7QM-3XPD-9RTV")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Your name").value).toBe("Enrico");
    fireEvent.click(screen.getByRole("combobox", { name: "Saved or sample deck" }));
    expect(screen.getByRole("option", { name: "Mein Deck" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /with your code/ })).toBeNull();
  });
});
