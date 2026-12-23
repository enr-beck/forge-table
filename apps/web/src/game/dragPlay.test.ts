import { describe, expect, it } from "vitest";
import {
  acceptsDrop,
  attackActions,
  attackerCandidates,
  blockActions,
  blockerCandidates,
  grabPoint,
  resolvePendingTarget,
  type PendingTarget,
} from "./dragPlay.ts";
import type { SelectionState } from "./reducer.ts";
import { blockState } from "../test/fixtures.ts";

const sel = (over: Partial<SelectionState>): SelectionState => ({
  cardIds: [],
  min: 0,
  max: 0,
  targets: [],
  chosen: [],
  actionableIds: [],
  autoTapIds: [],
  shownCards: [],
  ...over,
});
const onBears: PendingTarget = { spellId: 101, target: { kind: "card", id: 203 }, until: 1000 };
const onAi: PendingTarget = { spellId: 101, target: { kind: "player", id: 2 }, until: 1000 };

describe("dropped target waits for Forge's target prompt", () => {
  it("keeps waiting while Forge offers nothing to pick (priority, mana payment)", () => {
    expect(resolvePendingTarget(onBears, null, 0)).toEqual({ send: null, done: false });
    expect(resolvePendingTarget(onBears, sel({ actionableIds: [5], autoTapIds: [5] }), 0)).toEqual({
      send: null,
      done: false,
    });
  });

  it("sends the target when Forge offers it: card → selectCard, player → selectPlayer", () => {
    expect(resolvePendingTarget(onBears, sel({ cardIds: [203, 204], min: 1, max: 1 }), 0)).toEqual({
      send: { kind: "selectCard", cardId: 203 },
      done: true,
    });
    expect(resolvePendingTarget(onAi, sel({ cardIds: [203], targets: [{ kind: "player", id: 2 }] }), 0)).toEqual({
      send: { kind: "selectPlayer", playerId: 2 },
      done: true,
    });
  });

  it("forgets the target when Forge offers other things, it is already chosen, or time ran out", () => {
    expect(resolvePendingTarget(onBears, sel({ cardIds: [204] }), 0)).toEqual({ send: null, done: true });
    expect(resolvePendingTarget(onAi, sel({ cardIds: [203] }), 0)).toEqual({ send: null, done: true });
    expect(resolvePendingTarget(onBears, sel({ cardIds: [203], chosen: [{ kind: "card", id: 203 }] }), 0)).toEqual({
      send: null,
      done: true,
    });
    expect(resolvePendingTarget(onBears, sel({ cardIds: [203] }), 1001)).toEqual({ send: null, done: true });
  });
});

describe("declaring blockers by drag & drop", () => {
  const asking = sel({ chosen: [{ kind: "card", id: 203 }], actionableIds: [120] });

  it("offers the creatures Forge marks while it asks for blocks", () => {
    expect([
      ...blockerCandidates(blockState, asking, {
        text: "",
        cardId: null,
        priority: false,
        shownCard: null,
        canRemember: false,
      }),
    ]).toEqual([120]);
  });

  it("offers none at priority, while targeting, in other phases and on your own turn", () => {
    const none = (...args: Parameters<typeof blockerCandidates>) => expect(blockerCandidates(...args).size).toBe(0);
    none(blockState, null, null);
    none(blockState, sel({ actionableIds: [120] }), null);
    none(blockState, { ...asking, cardIds: [203] }, null);
    none(blockState, asking, { text: "", cardId: 101, priority: false, shownCard: null, canRemember: false });
    none({ ...blockState, phase: "COMBAT_DAMAGE" }, asking, null);
    none({ ...blockState, activePlayerId: 1 }, asking, null);
  });

  it("clicks the attacker, then the blocker; nothing if it already blocks that attacker", () => {
    expect(blockActions(blockState, 120, 203)).toEqual([
      { kind: "selectCard", cardId: 203 },
      { kind: "selectCard", cardId: 120 },
    ]);
    const blocked = { ...blockState, combat: { attackers: [{ attackerId: 203, defender: null, blockerIds: [120] }] } };
    expect(blockActions(blocked, 120, 203)).toEqual([]);
  });
});

describe("declaring attackers by drag & drop (phase 050)", () => {
  const attackState = { ...blockState, phase: "COMBAT_DECLARE_ATTACKERS", activePlayerId: 1, combat: null };
  it("offers Forge's actionable creatures on your battlefield, only while the buttons say attack", () => {
    const selection = sel({ actionableIds: [120, 203] });
    expect([...attackerCandidates(attackState, selection, true)]).toEqual([120]);
    expect(attackerCandidates(attackState, selection, false).size).toBe(0);
    expect(attackerCandidates(attackState, null, true).size).toBe(0);
  });
  it("picks the defender first, then the creature; nothing if it already attacks that defender", () => {
    expect(attackActions(attackState, 120, { kind: "player", id: 3 })).toEqual([
      { kind: "selectPlayer", playerId: 3 },
      { kind: "selectCard", cardId: 120 },
    ]);
    expect(attackActions(attackState, 120, { kind: "card", id: 301 })).toEqual([
      { kind: "selectCard", cardId: 301 },
      { kind: "selectCard", cardId: 120 },
    ]);
    const attacking = {
      ...attackState,
      combat: { attackers: [{ attackerId: 120, defender: { kind: "player" as const, id: 3 }, blockerIds: [] }] },
    };
    expect(attackActions(attacking, 120, { kind: "player", id: 3 })).toEqual([]);
    expect(attackActions(attacking, 120, { kind: "player", id: 4 })).toHaveLength(2);
  });
});

describe("grabPoint", () => {
  it("gives the grabbed spot as a share of the card, kept inside it", () => {
    const rect = { left: 100, top: 200, width: 80, height: 120 };
    expect(grabPoint(rect, 120, 230)).toEqual({ x: 0.25, y: 0.25 });
    expect(grabPoint(rect, 90, 400)).toEqual({ x: 0, y: 1 });
    expect(grabPoint({ left: 0, top: 0, width: 0, height: 0 }, 5, 5)).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe("acceptsDrop (phase 047): only Forge's targets of the dragged card", () => {
  const selection = sel({
    actionableIds: [101, 102],
    dropTargets: [
      { cardId: 101, targets: [{ kind: "card", id: 203 }] },
      { cardId: 102, targets: [] },
    ],
  });

  it("a spell with targets takes only those", () => {
    expect(acceptsDrop(selection, 101, { kind: "card", id: 203 })).toBe(true);
    expect(acceptsDrop(selection, 101, { kind: "card", id: 204 })).toBe(false);
    expect(acceptsDrop(selection, 101, { kind: "player", id: 2 })).toBe(false);
  });

  it("a spell without targets (a creature) takes no card or player", () => {
    expect(acceptsDrop(selection, 102, { kind: "card", id: 203 })).toBe(false);
    expect(acceptsDrop(selection, 102, { kind: "player", id: 2 })).toBe(false);
  });

  it("a card Forge named nothing for takes anything, as before", () => {
    expect(acceptsDrop(selection, 105, { kind: "player", id: 2 })).toBe(true);
    expect(acceptsDrop(sel({}), 101, { kind: "card", id: 204 })).toBe(true);
    expect(acceptsDrop(null, 101, { kind: "card", id: 204 })).toBe(true);
  });
});
