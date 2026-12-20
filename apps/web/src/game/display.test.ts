import { describe, expect, it } from "vitest";
import { focusedOpponent, loyaltyText, manaSymbols, seats } from "./display.ts";
import { fixtureState, fourPlayerState } from "../test/fixtures.ts";

describe("display helpers", () => {
  it("Forge's 'no cost' shows no mana symbols", () => {
    expect(manaSymbols("no cost")).toEqual([]);
    expect(manaSymbols(null)).toEqual([]);
    expect(manaSymbols("{2}{R}{R}")).toEqual(["2", "R", "R"]);
  });

  it("empty loyalty is not shown", () => {
    expect(loyaltyText("")).toBeNull();
    expect(loyaltyText("3")).toBe("3");
  });
});

describe("seats (phase 048)", () => {
  it("two players: you and the one opponent", () => {
    const { me, opponents } = seats(fixtureState);
    expect(me?.id).toBe(fixtureState.youId);
    expect(opponents.map((p) => p.id)).toEqual(fixtureState.players.filter((p) => p.id !== me?.id).map((p) => p.id));
  });

  it("four players: the opponents in turn order, starting with the player after you", () => {
    const { me, opponents } = seats(fourPlayerState);
    expect(me?.id).toBe(1);
    expect(opponents.map((p) => p.name)).toEqual(["Bo", "Chris", "Dana"]);
  });
});

describe("focusedOpponent (phase 048)", () => {
  const { opponents } = seats(fourPlayerState);
  const out = opponents.map((p) => (p.id === 3 ? { ...p, out: true } : p));

  it("a clicked opponent stays large, else the active one, else Forge's chosen player, else the one before", () => {
    expect(focusedOpponent(opponents, 4, 3, 2, null)?.id).toBe(4);
    expect(focusedOpponent(opponents, null, 3, 2, 4)?.id).toBe(3);
    expect(focusedOpponent(opponents, null, 1, 2, 4)?.id).toBe(2); // your turn: e.g. the defender you picked
    expect(focusedOpponent(opponents, null, 1, null, 4)?.id).toBe(4);
    expect(focusedOpponent(opponents, null, null, null, null)?.id).toBe(2);
  });

  it("a player who is out is large only when clicked", () => {
    expect(focusedOpponent(out, null, null, null, 3)?.id).toBe(2);
    expect(focusedOpponent(out, 3, null, null, null)?.id).toBe(3);
  });
});
