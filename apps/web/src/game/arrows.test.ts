import { describe, expect, it } from "vitest";
import { refKey, tableArrows } from "./arrows.ts";
import type { SelectionState } from "./reducer.ts";
import { fixture, fixtureState } from "../test/fixtures.ts";

const { type: _type, ...fromFixture } = fixture("selection");
const selection: SelectionState = fromFixture;

const keys = (arrows: ReturnType<typeof tableArrows>) =>
  arrows.map((a) => `${a.kind} ${refKey(a.from)} -> ${refKey(a.to)}`);

describe("tableArrows", () => {
  it("stack targets and combat from the state", () => {
    expect(keys(tableArrows(fixtureState, null, null))).toEqual([
      "target stack:301 -> card:203",
      "target stack:302 -> stack:301",
      "attack card:120 -> player:2",
      "block card:203 -> card:120",
    ]);
  });

  it("an attacker without defender gets no arrow", () => {
    const arrows = tableArrows(fixtureState, null, null);
    expect(arrows.some((a) => a.from.kind === "card" && a.from.id === 121)).toBe(false);
  });

  it("while a prompt points at a card: from that card to what is chosen so far", () => {
    const inPanel = { ...fixtureState.players[0]!.hand[0]!, id: 101 };
    const onlyShown: SelectionState = { ...selection, shownCards: [inPanel] };
    expect(keys(tableArrows(fixtureState, onlyShown, 203)).some((k) => k.startsWith("targeting"))).toBe(false);
    const withChosen: SelectionState = {
      ...selection,
      chosen: [
        { kind: "card", id: 203 },
        { kind: "player", id: 2 },
      ],
    };
    const targeting = keys(tableArrows(fixtureState, withChosen, 101)).filter((k) => k.startsWith("targeting"));
    expect(targeting).toEqual(["targeting card:101 -> card:203", "targeting card:101 -> player:2"]);
  });

  it("no targeting arrows without a prompt card, and none to the card itself", () => {
    expect(keys(tableArrows(fixtureState, selection, null)).some((k) => k.startsWith("targeting"))).toBe(false);
    // the fixture selection has only card 101 chosen
    expect(keys(tableArrows(fixtureState, selection, 101)).some((k) => k.startsWith("targeting"))).toBe(false);
  });

  it("nothing on an empty table", () => {
    expect(tableArrows({ ...fixtureState, stack: [], combat: null }, null, null)).toEqual([]);
  });
});
