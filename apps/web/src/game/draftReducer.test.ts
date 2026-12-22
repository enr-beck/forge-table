import { describe, expect, it } from "vitest";
import type { ServerMessage } from "@forge-table/protocol";
import { initialState, reducer, type ClientState } from "./reducer.ts";
import { fixture } from "../test/fixtures.ts";

const apply = (state: ClientState, ...messages: ServerMessage[]) =>
  messages.reduce((s, message) => reducer(s, { type: "server", message }), state);

describe("draft state", () => {
  const joined = fixture("draftJoined");

  it("collects draft, pack, pool and log after draftJoined", () => {
    let s = reducer(initialState, { type: "draftEntering" });
    expect(s.draftEntering).toBe(true);
    s = apply(
      s,
      fixture("draft"),
      joined,
      fixture("draft"),
      fixture("draftPack"),
      fixture("draftPool"),
      fixture("draftLog"),
      fixture("suggestedLands"),
      fixture("suggestedDeck"),
    );
    expect(s.draft?.suggestedLands).toEqual({ lands: [0, 0, 8, 0, 9] });
    expect(s.draft?.suggestedDeck).toEqual({ main: [1], lands: [0, 0, 8, 0, 9] });
    expect(s.draftEntering).toBe(false);
    expect(s.draft?.seat).toBe(2);
    expect(s.draft?.info?.phase).toBe("drafting");
    expect(s.draft?.pack?.step).toBe(4);
    expect(s.draft?.pack?.cards).toHaveLength(2);
    expect(s.draft?.pool).toHaveLength(2);
    expect(s.draft?.log?.seed).toBe("3F2A09C1D4E5B677");
    // a resume of the same seat keeps what we have
    expect(apply(s, joined).draft).toBe(s.draft);
  });

  it("keeps the draft when a drafted match ends or its room is lost", () => {
    let s = apply(initialState, joined, fixture("draft"), fixture("joined"), fixture("state"));
    expect(s.seat).toBe(1);
    s = reducer(s, { type: "leaveMatch" });
    expect(s.seat).toBeNull();
    expect(s.game).toBeNull();
    expect(s.draft?.info).not.toBeNull();
    s = apply(s, fixture("joined"), { type: "error", code: "room_closed", text: "" });
    expect(s.draft?.info).not.toBeNull();
    expect(s.sessionLost).toBeNull();
  });

  it("takes back the message about a wrong cube list once the gateway accepted a cube", () => {
    const wrong: ServerMessage = { type: "error", code: "bad_cube", text: "Unknown cards in the cube: Shokc" };
    const refused = apply(initialState, joined, fixture("draft"), wrong);
    expect(refused.notices).toHaveLength(1);
    expect(apply(refused, fixture("draft")).notices).toHaveLength(1);
    const cube = { id: null, name: "Mine", cards: 400, draftSeats: 8, sealedSeats: 4, leftOut: [] };
    expect(apply(refused, { ...fixture("draft"), setMode: "cube", cube }).notices).toEqual([]);
  });

  it("drops the draft when its seat is lost", () => {
    const s = apply(initialState, joined, fixture("draft"), { type: "error", code: "draft_closed", text: "" });
    expect(s.draft).toBeNull();
    expect(s.sessionLost).toBe("closed");
    const quiet = apply(initialState, { type: "error", code: "invalid_draft_token", text: "" });
    expect(quiet.sessionLost).toBeNull();
    expect(reducer(apply(initialState, joined), { type: "leaveDraft" }).draft).toBeNull();
  });
});
