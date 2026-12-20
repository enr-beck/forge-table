import { describe, expect, it } from "vitest";
import { noticeFor } from "./notices.ts";
import { fixtureState } from "../test/fixtures.ts";

const you = fixtureState.youId!;
const opponent = fixtureState.players.find((p) => p.id !== you)!.id;
const item = fixtureState.stack[0]!;

describe("noticeFor (phase 047)", () => {
  it("your turn: once per turn", () => {
    const game = { ...fixtureState, activePlayerId: you, stack: [] };
    expect(noticeFor(game, true, false)).toEqual({ kind: "yourTurn", key: `turn:${game.turn}` });
    expect(noticeFor({ ...game, activePlayerId: opponent }, true, false)).toBeNull();
  });

  it("you have priority over an opponent's spell, unless the client passes anyway", () => {
    const game = { ...fixtureState, activePlayerId: opponent, stack: [{ ...item, id: 9, controllerId: opponent }] };
    expect(noticeFor(game, true, false)).toEqual({ kind: "respond", key: "respond:9" });
    expect(noticeFor(game, true, true)).toBeNull();
    expect(noticeFor(game, false, false)).toBeNull();
    expect(noticeFor({ ...game, stack: [{ ...item, controllerId: you }] }, true, false)).toBeNull();
  });
});
