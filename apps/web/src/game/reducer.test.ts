import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, SERVER_MESSAGE_TYPES, type ServerMessage } from "@forge-table/protocol";
import { initialState, MAX_NOTICES, reducer, type ClientState } from "./reducer.ts";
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

  it("welcome stores the version; a mismatch adds an error notice", () => {
    const ok = server(initialState, { type: "welcome", protocolVersion: PROTOCOL_VERSION });
    expect(ok.serverProtocolVersion).toBe(PROTOCOL_VERSION);
    expect(ok.notices).toEqual([]);
    const bad = server(initialState, { type: "welcome", protocolVersion: PROTOCOL_VERSION + 1 });
    expect(bad.notices[0]).toMatchObject({ level: "error", code: "protocol_mismatch" });
  });

  it("state replaces the game", () => {
    expect(server(initialState, fixture("state")).game).toBe(fixtureState);
  });

  it("prompt and buttons are stored as sent", () => {
    const s = server(server(initialState, fixture("prompt")), fixture("buttons"));
    expect(s.prompt).toEqual({ text: "Play a spell or pass priority.", cardId: null });
    expect(s.buttons).toEqual({ okLabel: "OK", cancelLabel: "End Turn", okEnabled: true, cancelEnabled: true, focusOk: true });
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

  it("gameOver stores the winner and closes request and prompt", () => {
    const s = server(server(withRequest(), fixture("prompt")), fixture("gameOver"));
    expect(s.gameOver).toEqual({ winner: "AI" });
    expect(s.request).toBeNull();
    expect(s.prompt).toBeNull();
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
});

describe("reducer: local events", () => {
  it("replySent for another request is ignored", () => {
    const s = withRequest();
    expect(reducer(s, { type: "replySent", requestId: 42 })).toBe(s);
  });

  it("closing the connection during a game marks it lost", () => {
    const started = reducer(reducer(initialState, { type: "connection", status: "open" }), { type: "gameRequested" });
    const lost = reducer(started, { type: "connection", status: "closed" });
    expect(lost.connectionLost).toBe(true);
    expect(reducer(initialState, { type: "connection", status: "closed" }).connectionLost).toBe(false);
  });

  it("closing after gameOver is not a lost connection", () => {
    const over = server(reducer(initialState, { type: "gameRequested" }), fixture("gameOver"));
    expect(reducer(over, { type: "connection", status: "closed" }).connectionLost).toBe(false);
  });

  it("dismissNotice removes one notice", () => {
    const s = server(server(initialState, fixture("notice")), fixture("error"));
    const after = reducer(s, { type: "dismissNotice", id: 1 });
    expect(after.notices.map((n) => n.id)).toEqual([2]);
  });

  it("reset returns to the start page but keeps the connection status", () => {
    let s = reducer(initialState, { type: "connection", status: "open" });
    s = server(reducer(s, { type: "gameRequested" }), fixture("state"));
    const r = reducer(s, { type: "reset" });
    expect(r.game).toBeNull();
    expect(r.gameRequested).toBe(false);
    expect(r.connection).toBe("open");
  });
});
