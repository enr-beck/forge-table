import { describe, expect, it } from "vitest";
import { combatRoles, selectionMarks, withTip } from "./marks.ts";
import type { SelectionState } from "./reducer.ts";
import { fixture, fixtureState } from "../test/fixtures.ts";

const { type: _type, ...fromFixture } = fixture("selection");
const selection: SelectionState = fromFixture;

describe("withTip", () => {
  it("marks the card of the tip above everything else, and nothing without a card", () => {
    const marks = withTip(selectionMarks(selection), 101);
    expect(marks.card(101)).toBe("tip");
    expect(marks.card(203)).toBe("selectable");
    expect(withTip(selectionMarks(selection), null).card(101)).toBe("chosen");
  });
});

describe("selectionMarks", () => {
  it("marks exactly what Forge reported", () => {
    const marks = selectionMarks(selection);
    expect(marks.card(203)).toBe("selectable");
    expect(marks.card(101)).toBe("chosen");
    expect(marks.card(110)).toBe("autoTap");
    expect(marks.card(111)).toBe("actionable");
    expect(marks.card(999)).toBeNull();
    expect(marks.player(2)).toBe("selectable");
    expect(marks.player(1)).toBeNull();
    expect(marks.stack(302)).toBe("selectable");
    expect(marks.stack(301)).toBeNull();
  });

  it("dims unmarked cards only while Forge marks some card as usable or selectable", () => {
    expect(selectionMarks(selection).dimUnmarked).toBe(true);
    const none = { ...selection, cardIds: [], actionableIds: [], autoTapIds: [] };
    expect(selectionMarks(none).dimUnmarked).toBe(false);
    expect(selectionMarks({ ...none, actionableIds: [5] }).dimUnmarked).toBe(true);
    expect(selectionMarks(null).dimUnmarked).toBe(false);
    expect(withTip(selectionMarks(none), 7).dimUnmarked).toBe(false);
  });

  it("chosen beats auto-tap beats selectable beats actionable", () => {
    const marks = selectionMarks({
      ...selection,
      cardIds: [1, 2, 3],
      chosen: [
        { kind: "card", id: 1 },
        { kind: "player", id: 2 },
      ],
      actionableIds: [1, 2, 3, 4],
      autoTapIds: [1, 2],
    });
    expect([1, 2, 3, 4].map((id) => marks.card(id))).toEqual(["chosen", "autoTap", "selectable", "actionable"]);
    expect(marks.player(2)).toBe("chosen");
  });

  it("no selection marks nothing", () => {
    const marks = selectionMarks(null);
    expect(marks.card(203)).toBeNull();
    expect(marks.player(2)).toBeNull();
    expect(marks.stack(302)).toBeNull();
  });
});

describe("combatRoles", () => {
  it("attackers and blockers from the combat view", () => {
    const roles = combatRoles(fixtureState.combat);
    expect(roles.get(120)).toBe("attacking");
    expect(roles.get(121)).toBe("attacking");
    expect(roles.get(203)).toBe("blocking");
    expect(roles.get(101)).toBeUndefined();
  });

  it("nothing outside combat", () => {
    expect(combatRoles(null).size).toBe(0);
  });
});
