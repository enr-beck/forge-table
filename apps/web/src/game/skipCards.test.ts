import { describe, expect, it } from "vitest";
import { addSkipped, NO_SKIPPED, onlySkippedLeft, removeSkipped, skipOffers, skippedNow } from "./skipCards.ts";
import { fixtureState } from "../test/fixtures.ts";

describe("cards skipped for this turn (phase 047)", () => {
  it("are forgotten when the turn changes", () => {
    const skipped = addSkipped(NO_SKIPPED, 3, 110);
    expect([...skippedNow(skipped, 3)]).toEqual([110]);
    expect([...skippedNow(skipped, 4)]).toEqual([]);
    expect([...skippedNow(addSkipped(skipped, 4, 111), 4)]).toEqual([111]);
    expect([...skippedNow(removeSkipped(skipped, 3, 110), 3)]).toEqual([]);
  });

  it("leave nothing to do only when every actionable card is skipped", () => {
    const ids = new Set([110]);
    expect(onlySkippedLeft([110], ids)).toBe(true);
    expect(onlySkippedLeft([110, 111], ids)).toBe(false);
    expect(onlySkippedLeft([], ids)).toBe(false);
  });

  it("are offered for actionable cards outside the hand only", () => {
    const bears = fixtureState.players.find((p) => p.id !== fixtureState.youId)!.battlefield[0]!;
    const permanent = { ...bears, id: 150, name: "Case of the Uneaten Feast", controllerId: fixtureState.youId };
    const game = {
      ...fixtureState,
      players: fixtureState.players.map((p) => (p.id === fixtureState.youId ? { ...p, battlefield: [permanent] } : p)),
    };
    expect(skipOffers(game, [101, 150]).map((c) => c.id)).toEqual([150]);
  });
});
