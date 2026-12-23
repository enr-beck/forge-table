import { describe, expect, it } from "vitest";
import type { CardState, GameState } from "@forge-table/protocol";
import type { ButtonsState, PromptState, SelectionState } from "../game/reducer.ts";
import { fixtureState } from "../test/fixtures.ts";
import { noteFor, tutorialAuto } from "./steps.ts";

const template = fixtureState.players.flatMap((p) => p.battlefield).find((c) => c.id === 203)!;
const card = (id: number, name: string, typeLine = "Creature - Goblin"): CardState => ({
  ...template,
  id,
  name,
  typeLine,
  tapped: false,
});
const mountain = (id: number) => card(id, "Mountain", "Basic Land - Mountain");
const goblin = card(4, "Raging Goblin");
const giant = card(5, "Hill Giant");
const brigand = card(9, "Goblin Brigand");

const YOU = fixtureState.youId!;
const OPPONENT = fixtureState.players.find((p) => p.id !== YOU)!.id;

interface Board {
  hand?: CardState[];
  battlefield?: CardState[];
  graveyard?: CardState[];
  opponentBattlefield?: CardState[];
  opponentLife?: number;
}

function board(b: Board, extra: Partial<GameState> = {}): GameState {
  return {
    ...fixtureState,
    turn: 1,
    phase: "MAIN1",
    activePlayerId: YOU,
    stack: [],
    combat: null,
    gameOver: false,
    ...extra,
    players: fixtureState.players.map((p) =>
      p.id === YOU
        ? {
            ...p,
            life: 20,
            hasPriority: true,
            hand: b.hand ?? [],
            battlefield: b.battlefield ?? [giant],
            graveyard: b.graveyard ?? [],
          }
        : { ...p, life: b.opponentLife ?? 5, hasPriority: false, battlefield: b.opponentBattlefield ?? [brigand] },
    ),
  };
}

const priority: PromptState = { text: "", cardId: null, priority: true, shownCard: null, canRemember: false };
const buttons = (extra: Partial<ButtonsState> = {}): ButtonsState => ({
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
  ...extra,
});
const playable = (...ids: number[]): SelectionState => ({
  cardIds: [],
  min: 0,
  max: 0,
  targets: [],
  chosen: [],
  actionableIds: ids,
  autoTapIds: [],
  shownCards: [],
});
const attack = (attackerId: number, blockerIds: number[] = []) => ({
  combat: { attackers: [{ attackerId, defender: { kind: "player" as const, id: OPPONENT }, blockerIds }] },
});
const note = (game: GameState, b = buttons(), s: SelectionState | null = null, p: PromptState | null = priority) =>
  noteFor(game, p, b, s);

describe("noteFor", () => {
  it("points at what Forge offers: a land first, then the creature, then its mana", () => {
    const hand = [mountain(1), goblin, mountain(2)];
    expect(note(board({ hand }), buttons(), playable(1, 2))).toMatchObject({
      title: "tutorial.land.title",
      lesson: 1,
      cardIds: [1, 2],
    });
    const landed = board({ hand: [goblin, mountain(2)], battlefield: [giant, mountain(1)] });
    expect(note(landed, buttons(), playable(4))).toMatchObject({ title: "tutorial.cast.title", cardIds: [4] });
    expect(note(landed, buttons({ autoPay: true }), playable(1), null)).toMatchObject({
      title: "tutorial.pay.title",
      cardIds: [1],
    });
  });

  it("explains the stack, the way into combat and the attack", () => {
    const stack = fixtureState.stack.length > 0 ? fixtureState.stack : [];
    expect(stack.length).toBeGreaterThan(0);
    expect(note(board({}, { stack }))?.title).toBe("tutorial.stack.title");
    const ready = { battlefield: [giant, goblin] };
    expect(note(board(ready))?.title).toBe("tutorial.toCombat.title");
    expect(note(board(ready), buttons({ attack: true }), null, null)).toMatchObject({
      title: "tutorial.attackFirst.title",
      cardIds: [4],
    });
    expect(note(board(ready, attack(4)), buttons({ attack: true }), null, null)).toMatchObject({
      title: "tutorial.attackConfirm.title",
      areas: ["ok"],
    });
  });

  it("says how the first attack ended", () => {
    const after = { phase: "MAIN2" };
    expect(note(board({ graveyard: [goblin] }, after))?.title).toBe("tutorial.endTurnBlocked.title");
    expect(note(board({ battlefield: [giant, goblin], opponentLife: 4 }, after))?.title).toBe(
      "tutorial.endTurnHit.title",
    );
    expect(note(board({ battlefield: [giant, goblin] }, after))?.title).toBe("tutorial.endTurn.title");
  });

  it("leads through the opponent's turn: wait, block, confirm", () => {
    const theirs = { turn: 2, activePlayerId: OPPONENT, phase: "COMBAT_DECLARE_BLOCKERS" };
    expect(note(board({}, theirs), buttons({ okEnabled: false }), null, null)).toMatchObject({
      title: "tutorial.opponentTurn.title",
      todo: null,
    });
    expect(note(board({}, { ...theirs, ...attack(9) }), buttons({ block: true }), null, null)).toMatchObject({
      title: "tutorial.block.title",
      cardIds: [5],
    });
    expect(note(board({}, { ...theirs, ...attack(9, [5]) }), buttons({ block: true }), null, null)?.title).toBe(
      "tutorial.blockConfirm.title",
    );
  });

  it("finishes the game: the way is clear only when the blocker is gone", () => {
    expect(note(board({ opponentBattlefield: [] }, { turn: 3 }))?.title).toBe("tutorial.toCombatBlocked.title");
    expect(note(board({}, { turn: 3 }))?.title).toBe("tutorial.toCombatAgain.title");
    expect(
      note(board({ battlefield: [giant, goblin] }, { turn: 3 }), buttons({ attack: true }), null, null),
    ).toMatchObject({ title: "tutorial.attackAll.title", cardIds: [4, 5] });
    expect(note(board({}, { turn: 3, gameOver: true }))).toBeNull();
  });

  it("still teaches the land and the creature when they were missed at first", () => {
    const missed = board({ hand: [mountain(1), goblin] }, { phase: "MAIN2" });
    expect(note(missed, buttons(), playable(1))?.title).toBe("tutorial.land.title");
    const later = board({ hand: [goblin], battlefield: [giant, mountain(1)] }, { turn: 3 });
    expect(note(later, buttons(), playable(4))?.title).toBe("tutorial.cast.title");
  });
});

describe("tutorialAuto", () => {
  it("lets the player pay and pass until the first creature is cast, then passes when nothing can be done", () => {
    expect(tutorialAuto(board({ hand: [goblin] }))).toMatchObject({ autoPay: false, autoPass: false });
    expect(tutorialAuto(board({}, { stack: fixtureState.stack }))).toMatchObject({ autoPass: false });
    expect(tutorialAuto(board({}))).toMatchObject({ autoPay: false, autoPass: true, autoEndMain: false });
    expect(note(board({}, { phase: "COMBAT_END" }), buttons({ autoPass: true }))).toBeNull();
  });
});
