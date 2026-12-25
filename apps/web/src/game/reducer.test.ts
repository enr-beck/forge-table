import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, SERVER_MESSAGE_TYPES, type ServerMessage } from "@forge-table/protocol";
import {
  disconnectedOpponents,
  drawOfferToAnswer,
  initialState,
  MAX_NOTICES,
  reducer,
  type ClientState,
} from "./reducer.ts";
import { fixture, fixtureState, requestFixture, serverMessages } from "../test/fixtures.ts";

const server = (state: ClientState, message: ServerMessage) => reducer(state, { type: "server", message });

function withRequest(): ClientState {
  const { requestId, request } = requestFixture("choose");
  return server(initialState, { type: "request", requestId, request });
}

describe("reducer: server messages", () => {
  it("fixtures cover every server message type", () => {
    expect(new Set(serverMessages.map((m) => m.type))).toEqual(new Set(SERVER_MESSAGE_TYPES));
  });

  it("a welcome of our version is silent; a mismatch adds an error notice", () => {
    const ok = server(initialState, {
      type: "welcome",
      protocolVersion: PROTOCOL_VERSION,
      scenario: null,
      scenarios: false,
    });
    expect(ok.notices).toEqual([]);
    const bad = server(initialState, {
      type: "welcome",
      protocolVersion: PROTOCOL_VERSION + 1,
      scenario: null,
      scenarios: false,
    });
    expect(bad.notices[0]).toMatchObject({ level: "error", code: "protocol_mismatch" });
  });

  it("state replaces the game", () => {
    expect(server(initialState, fixture("state")).game).toBe(fixtureState);
  });

  it("selection is stored as sent and replaces the previous one", () => {
    const first = server(initialState, fixture("selection"));
    expect(first.selection).toEqual({
      cardIds: [203],
      min: 1,
      max: 1,
      targets: [
        { kind: "player", id: 2 },
        { kind: "stack", id: 302 },
      ],
      chosen: [{ kind: "card", id: 101 }],
      actionableIds: [110, 111],
      autoTapIds: [110],
      shownCards: [],
      dropTargets: [
        { cardId: 110, targets: [] },
        {
          cardId: 111,
          targets: [
            { kind: "player", id: 2 },
            { kind: "card", id: 203 },
          ],
        },
      ],
    });
    const none = {
      type: "selection",
      cardIds: [],
      min: 0,
      max: 0,
      targets: [],
      chosen: [],
      actionableIds: [],
      autoTapIds: [],
      shownCards: [],
      dropTargets: [],
    } as const;
    expect(server(first, none).selection?.cardIds).toEqual([]);
  });

  it("drawOffer is kept until the game is over or the next game starts (phase 048)", () => {
    const playing = server(initialState, fixture("state"));
    const offered = server(playing, {
      type: "drawOffer",
      offererId: 2,
      votes: [{ playerId: 1, vote: "pending" }],
      result: null,
    });
    expect(drawOfferToAnswer(offered.drawOffer, 1)).toBe(true);
    expect(drawOfferToAnswer(offered.drawOffer, 2)).toBe(false);
    expect(offered.notices).toHaveLength(0); // someone else's offer: the dialog asks, no notice
    const over = server(offered, { type: "gameOver", winner: null, match: null });
    expect(over.drawOffer).toBeNull();

    const declined = server(playing, { type: "drawOffer", offererId: 2, votes: [], result: "declined" });
    expect(declined.notices).toHaveLength(0); // not your offer
    const ended = { ...declined, gameOver: { winner: null, match: null, nextGameSent: true } };
    expect(server(ended, fixture("state")).drawOffer).toBeNull(); // the next game of the match
  });

  it("gameLog adds lines; reset starts the log again", () => {
    const line = (text: string) => ({ kind: "stackAdd" as const, text, cardId: null });
    let state = server(initialState, { type: "gameLog", reset: true, entries: [line("a")] });
    state = server(state, { type: "gameLog", reset: false, entries: [line("b"), line("c")] });
    expect(state.gameLog.map((e) => e.text)).toEqual(["a", "b", "c"]);
    state = server(state, { type: "gameLog", reset: true, entries: [line("d")] });
    expect(state.gameLog.map((e) => e.text)).toEqual(["d"]);
  });

  it("gameOver clears the selection", () => {
    const s = server(server(initialState, fixture("selection")), fixture("gameOver"));
    expect(s.selection).toBeNull();
  });

  it("numbers every coin flip, so the table shows each one once; a game's end clears it", () => {
    const once = server(initialState, fixture("coinFlip"));
    expect(once.coinFlip).toEqual({ id: 1, playerId: 2, heads: false, startingToss: false });
    const twice = server(once, fixture("coinFlip"));
    expect(twice.coinFlip?.id).toBe(2);
    expect(server(twice, fixture("gameOver")).coinFlip).toBeNull();
  });

  it("numbers dice rolls and cards flipped onto the battlefield like coin flips (phase 056)", () => {
    const rolled = server(server(initialState, fixture("diceRoll")), fixture("diceRoll"));
    expect(rolled.diceRoll).toEqual({
      id: 2,
      dice: [
        { sides: 6, result: 4 },
        { sides: 20, result: 17 },
      ],
    });
    const flipped = server(rolled, fixture("flipOntoBattlefield"));
    expect(flipped.cardFlip).toEqual({
      id: 1,
      cardId: 150,
      cardName: "Chaos Orb",
      timesFlipped: 2,
      hitNames: ["Grizzly Bears", null],
    });
    const over = server(flipped, fixture("gameOver"));
    expect(over.diceRoll).toBeNull();
    expect(over.cardFlip).toBeNull();
  });

  it("a tip stays until the state, the prompt or anything Forge asks changes", () => {
    const tipped = server(initialState, fixture("tip"));
    expect(tipped.tip).toEqual({
      kind: "spell",
      cardId: 101,
      cardName: "Lightning Bolt",
      ability: "Lightning Bolt deals 3 damage to any target.",
    });
    for (const type of ["notice", "pong", "room"] as const) expect(server(tipped, fixture(type)).tip).not.toBeNull();
    for (const type of ["state", "prompt", "buttons", "selection", "request", "gameOver"] as const) {
      expect(server(tipped, fixture(type)).tip).toBeNull();
    }
  });

  it("a tip can be asked for until the prompt is answered; the buttons stay the same object", () => {
    const asked = server(initialState, fixture("buttons"));
    expect(asked.canTip).toBe(true);
    const answered = reducer(asked, { type: "promptAnswered" });
    expect(answered.canTip).toBe(false);
    expect(answered.buttons).toBe(asked.buttons); // a new object would make auto-pass act again
    expect(server(answered, fixture("buttons")).canTip).toBe(true);
  });

  it("another player's tip becomes a notice", () => {
    const s = server(initialState, fixture("tipTaken"));
    expect(s.notices).toMatchObject([{ level: "info", code: "tip_taken", text: "Sam" }]);
    expect(s.tip).toBeNull();
  });

  it("prompt and buttons are stored as sent", () => {
    const s = server(server(initialState, fixture("prompt")), fixture("buttons"));
    expect(s.prompt).toEqual({
      text: "Play a spell or pass priority.",
      cardId: null,
      priority: true,
      shownCard: null,
      canRemember: false,
    });
    expect(s.buttons).toEqual({
      okLabel: "OK",
      cancelLabel: "End Turn",
      okEnabled: true,
      cancelEnabled: true,
      focusOk: true,
      autoPay: false,
      autoPass: false,
      autoEndMain: false,
      question: false,
      mulligan: null,
      attack: false,
      block: false,
    });
  });

  it("request opens, a newer request replaces it", () => {
    const first = withRequest();
    expect(first.request).toMatchObject({ requestId: 2, submitted: false, error: null });
    const { requestId, request } = requestFixture("input");
    expect(server(first, { type: "request", requestId, request }).request?.requestId).toBe(requestId);
  });

  it("requestCancelled closes only the matching request", () => {
    const s = withRequest();
    expect(server(s, { type: "requestCancelled", requestId: 99 }).request).not.toBeNull();
    expect(server(s, { type: "requestCancelled", requestId: 2 }).request).toBeNull();
  });

  it("notice is queued with an id, at most MAX_NOTICES kept", () => {
    let s = initialState;
    for (let i = 0; i < MAX_NOTICES + 2; i++) s = server(s, fixture("notice"));
    expect(s.notices).toHaveLength(MAX_NOTICES);
    expect(s.notices[0]).toMatchObject({ source: "forge", level: "error", text: "Something went wrong." });
    expect(s.notices.at(-1)?.id).toBe(MAX_NOTICES + 2);
  });

  it("boardLimit warns first, then explains the draw until the next game of the match", () => {
    const warned = server(withRequest(), {
      type: "boardLimit",
      reached: false,
      kind: "permanents",
      playerName: "Sam",
      count: 269,
      limit: 500,
    });
    expect(warned.boardLimit).toBeNull();
    expect(warned.notices.at(-1)).toMatchObject({ code: "board_large", board: { playerName: "Sam", count: 269 } });
    const reached = server(warned, {
      type: "boardLimit",
      reached: true,
      kind: "permanents",
      playerName: "Sam",
      count: 501,
      limit: 500,
    });
    const over = server(reached, { type: "gameOver", winner: null, match: null });
    expect(over.boardLimit).toEqual({ kind: "permanents", playerName: "Sam", count: 501, limit: 500 });
    const next = server(over, { type: "state", state: { ...fixtureState, gameOver: false } });
    expect(next.boardLimit).toBeNull();
  });

  it("gameOver stores the winner and closes request and prompt", () => {
    const s = server(server(withRequest(), fixture("prompt")), fixture("gameOver"));
    expect(s.gameOver).toEqual({ winner: "AI", match: null, nextGameSent: false });
    expect(s.request).toBeNull();
    expect(s.prompt).toBeNull();
  });

  it("phase 012: gameOver keeps the match score; the next game's state closes it", () => {
    const match = serverMessages.find((m) => m.type === "gameOver" && m.match !== null && !m.match.over);
    if (match?.type !== "gameOver") throw new Error("no match fixture");
    let s = server(server(initialState, fixture("state")), match);
    expect(s.gameOver?.match?.game).toBe(2);
    s = reducer(s, { type: "nextGameSent" });
    expect(s.gameOver?.nextGameSent).toBe(true);
    // A state of the finished game keeps the result; the next game's state ends it.
    s = server(s, { type: "state", state: { ...fixture("state").state, gameOver: true } });
    expect(s.gameOver).not.toBeNull();
    s = server(s, fixture("state"));
    expect(s.gameOver).toBeNull();
  });

  it("error becomes a gateway notice", () => {
    const s = server(initialState, fixture("error"));
    expect(s.notices[0]).toMatchObject({ source: "gateway", code: "bad_message", text: "Unknown message type." });
  });

  it("invalid_reply after a sent reply reopens the dialog with the error", () => {
    const sent = reducer(withRequest(), { type: "replySent", requestId: 2 });
    expect(sent.request?.submitted).toBe(true);
    const back = server(sent, { type: "error", code: "invalid_reply", text: "Index 7 out of range" });
    expect(back.request).toMatchObject({ requestId: 2, submitted: false, error: "Index 7 out of range" });
    expect(back.notices).toEqual([]);
  });

  it("invalid_reply without a sent reply is a normal notice", () => {
    const s = server(initialState, { type: "error", code: "invalid_reply", text: "No open request" });
    expect(s.notices).toHaveLength(1);
  });

  it("pong changes nothing", () => {
    expect(server(initialState, fixture("pong"))).toBe(initialState);
  });

  it("card search: the next cards of the same search are added, a late part of another is dropped", () => {
    const [first, next] = serverMessages.filter((m) => m.type === "cardSearch");
    if (first?.type !== "cardSearch" || next?.type !== "cardSearch") throw new Error("fixtures");
    const s = server(server(initialState, first), next);
    expect(s.deckEditor.search?.cards.map((c) => c.name)).toEqual([...first.cards, ...next.cards].map((c) => c.name));
    expect(s.deckEditor.search?.more).toBe(false);
    // Sent twice: the cards no longer fit after those shown.
    expect(server(s, next).deckEditor.search?.cards).toHaveLength(first.cards.length + next.cards.length);
    expect(server(server(initialState, first), { ...next, searchId: 99 }).deckEditor.search?.cards).toHaveLength(
      first.cards.length,
    );
  });
});

describe("reducer: local events", () => {
  it("replySent for another request is ignored", () => {
    const s = withRequest();
    expect(reducer(s, { type: "replySent", requestId: 42 })).toBe(s);
  });

  it("a closed connection keeps the game (the seat is resumed) but drops the open dialog", () => {
    let s = server(server(initialState, joinedFixture()), fixture("state"));
    s = server(s, { type: "request", ...requestFixture("confirm") });
    const closed = reducer(s, { type: "connection", status: "closed" });
    expect(closed.game).toBe(fixtureState);
    expect(closed.seat).toBe(1);
    expect(closed.request).toBeNull();
    expect(closed.sessionLost).toBeNull();
  });

  it("a closed connection while entering a room ends the waiting", () => {
    const s = reducer(initialState, { type: "entering" });
    expect(s.entering).toBe(true);
    expect(reducer(s, { type: "connection", status: "closed" }).entering).toBe(false);
  });

  it("dismissNotice removes one notice", () => {
    const s = server(server(initialState, fixture("notice")), fixture("error"));
    const after = reducer(s, { type: "dismissNotice", id: 1 });
    expect(after.notices.map((n) => n.id)).toEqual([2]);
  });

  it("reset returns to the start page but keeps the connection status", () => {
    let s = reducer(initialState, { type: "connection", status: "open" });
    s = server(server(s, joinedFixture()), fixture("state"));
    const r = reducer(s, { type: "reset" });
    expect(r.game).toBeNull();
    expect(r.seat).toBeNull();
    expect(r.connection).toBe("open");
  });
});

describe("reducer: rooms", () => {
  it("joined stores the seat and ends entering", () => {
    const s = server(reducer(initialState, { type: "entering" }), joinedFixture());
    expect(s.seat).toBe(1);
    expect(s.entering).toBe(false);
  });

  it("a scenario room and the scenario of welcome are stored (phase 059)", () => {
    const room = serverMessages.find((m) => m.type === "room" && m.scenario !== null);
    const welcome = serverMessages.find((m) => m.type === "welcome" && m.scenario !== null);
    if (room?.type !== "room" || welcome?.type !== "welcome") throw new Error("fixtures without a scenario");
    const s = server(server(initialState, welcome), room);
    expect(s.room?.scenario).toEqual(room.scenario);
    expect(s.serverScenario).toEqual(welcome.scenario);
    expect(reducer(s, { type: "reset" }).serverScenario).toEqual(welcome.scenario);
  });

  it("room and deckResult are stored as sent", () => {
    const room = fixture("room");
    const s = server(server(initialState, room), fixture("deckResult"));
    expect(s.room).toEqual({
      code: room.code,
      phase: room.phase,
      seats: room.seats,
      mode: room.mode,
      puzzle: null,
      spectators: room.spectators,
      scenario: null,
    });
    expect(s.deckResult).toEqual({ ok: true, cardCount: 60, text: null });
  });

  it("watching a room (phase 051): no seat, entering ends, and room_closed reports the lost room", () => {
    const s = server(reducer(initialState, { type: "entering" }), fixture("watching"));
    expect(s.watching).toEqual({ roomCode: "P4HN8R", name: "Kim" });
    expect(s.seat).toBeNull();
    expect(s.entering).toBe(false);
    const closed = server(s, { type: "error", code: "room_closed", text: "" });
    expect(closed.watching).toBeNull();
    expect(closed.sessionLost).toBe("closed");
  });

  it("an error while entering (e.g. wrong code) ends entering and shows a notice", () => {
    const s = server(reducer(initialState, { type: "entering" }), {
      type: "error",
      code: "room_not_found",
      text: "No free seat",
    });
    expect(s.entering).toBe(false);
    expect(s.notices[0]).toMatchObject({ code: "room_not_found" });
  });

  it("invalid_token, replaced and room_closed end the seat; reported only if we had one", () => {
    const inGame = server(server(initialState, joinedFixture()), fixture("state"));
    for (const [code, reason] of [
      ["invalid_token", "invalid"],
      ["replaced", "replaced"],
      ["room_closed", "closed"],
    ] as const) {
      const s = server(inGame, { type: "error", code, text: "" });
      expect(s.sessionLost).toBe(reason);
      expect(s.seat).toBeNull();
      expect(s.game).toBeNull();
      expect(s.notices).toEqual([]);
    }
    // Stale token after a page reload: silently back to the start page.
    expect(server(initialState, { type: "error", code: "invalid_token", text: "" }).sessionLost).toBeNull();
  });

  it("a lost seat and going back to the start page keep the same lists, and nothing of the game", () => {
    const loaded = server(server(initialState, fixture("puzzles")), fixture("draftSets"));
    const inGame = server(server(loaded, joinedFixture()), fixture("state"));
    const reset = reducer(inGame, { type: "reset" });
    expect(reset).toEqual(loaded);
    expect(server(inGame, { type: "error", code: "invalid_token", text: "" })).toEqual({
      ...reset,
      sessionLost: "invalid",
    });
  });

  it("disconnectedOpponents lists other humans who dropped during a game", () => {
    const base = server(initialState, joinedFixture()); // we are seat 1
    const playing = (connected0: boolean) =>
      server(base, {
        type: "room",
        spectators: [],
        scenario: null,
        mode: "constructed",
        puzzle: null,
        code: "K7QX2M",
        phase: "playing",
        seats: [
          {
            seat: 0,
            kind: "human",
            name: "Alex",
            ready: true,
            connected: connected0,
            deckOk: true,
            cardBack: null,
            background: null,
            bracket: null,
          },
          {
            seat: 1,
            kind: "human",
            name: "Sam",
            ready: true,
            connected: true,
            deckOk: true,
            cardBack: null,
            background: null,
            bracket: null,
          },
        ],
      });
    expect(disconnectedOpponents(playing(false)).map((s) => s.name)).toEqual(["Alex"]);
    expect(disconnectedOpponents(playing(true))).toEqual([]);
  });
});

function joinedFixture(): Extract<ServerMessage, { type: "joined" }> {
  return fixture("joined");
}
