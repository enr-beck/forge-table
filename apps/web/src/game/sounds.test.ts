import { afterEach, describe, expect, it } from "vitest";
import type { GameState } from "@forge-table/protocol";
import type { ButtonsState, OpenRequest } from "./reducer.ts";
import {
  attentionKey,
  gameOverSound,
  loadSoundSettings,
  MERGE_MS,
  saveSoundSettings,
  SOUND_DEFAULTS,
  SOUND_KEYS,
  SoundMerger,
  soundsForEvents,
  turnSound,
} from "./sounds.ts";
import { fixtureState, requestFixture } from "../test/fixtures.ts";

afterEach(() => localStorage.clear());

const you = fixtureState.youId!;
const opponent = fixtureState.players.find((p) => p.id !== you)!.id;
const item = fixtureState.stack[0]!;

const idle: ButtonsState = {
  okLabel: null,
  cancelLabel: null,
  okEnabled: false,
  cancelEnabled: false,
  focusOk: false,
  autoPay: false,
  autoPass: false,
  autoEndMain: false,
  question: false,
  mulligan: null,
  attack: false,
  block: false,
};
const canAnswer: ButtonsState = { ...idle, okLabel: "OK", okEnabled: true };

function withPriority(game: GameState, playerId: number): GameState {
  return { ...game, players: game.players.map((p) => ({ ...p, hasPriority: p.id === playerId })) };
}

describe("soundsForEvents (phase 049)", () => {
  it("one sound per kind, damage and combat damage by whom it hit", () => {
    expect(
      soundsForEvents(
        [
          { kind: "draw", playerId: you, count: 7 },
          { kind: "draw", playerId: opponent, count: 1 },
          { kind: "damage", playerId: opponent, count: 1 },
          { kind: "combatDamage", playerId: you, count: 2 },
          { kind: "countered", playerId: opponent, count: 1 },
        ],
        you,
      ),
    ).toEqual(["draw", "damageThem", "combatDamageYou", "countered"]);
    expect(soundsForEvents([{ kind: "damage", playerId: you, count: 1 }], you)).toEqual(["damageYou"]);
  });
});

describe("SoundMerger", () => {
  it("lets the same kind through once per MERGE_MS, other kinds at once", () => {
    const m = new SoundMerger();
    expect(m.admit("draw", 1000)).toBe(true);
    expect(m.admit("draw", 1000 + MERGE_MS - 1)).toBe(false);
    expect(m.admit("damageYou", 1001)).toBe(true);
    expect(m.admit("draw", 1000 + MERGE_MS)).toBe(true);
  });
});

describe("turnSound", () => {
  it("your turn or theirs, keyed by the turn; nothing before the first turn or after the game", () => {
    const game = { ...fixtureState, turn: 4, activePlayerId: you, gameOver: false };
    expect(turnSound(game)).toEqual({ kind: "yourTurn", key: "turn:4" });
    expect(turnSound({ ...game, activePlayerId: opponent })).toEqual({ kind: "theirTurn", key: "turn:4" });
    expect(turnSound({ ...game, turn: 0 })).toBeNull();
    expect(turnSound({ ...game, gameOver: true })).toBeNull();
  });
});

describe("attentionKey", () => {
  const game: GameState = { ...fixtureState, gameOver: false, stack: [] };
  const request: OpenRequest = {
    requestId: 7,
    request: requestFixture("choose").request,
    submitted: false,
    error: null,
  };

  it("an open question, unless answered already or by the client itself", () => {
    expect(attentionKey(game, idle, request, false, false)).toBe("request:7");
    expect(attentionKey(game, idle, { ...request, submitted: true }, false, false)).toBeNull();
    expect(attentionKey(game, idle, request, true, false)).toBeNull();
  });

  it("blockers, yes/no and mulligan questions", () => {
    expect(attentionKey(game, { ...canAnswer, block: true }, null, false, false)).toBe(`block:${game.turn}`);
    expect(attentionKey(game, { ...canAnswer, question: true }, null, false, false)).toBe(
      `question:${game.turn}:${game.phase}`,
    );
    expect(attentionKey(game, { ...canAnswer, mulligan: "keep" }, null, false, false)).not.toBeNull();
    expect(attentionKey(game, { ...idle, block: true }, null, false, false)).toBeNull();
  });

  it("priority over an opponent's spell, unless auto-pass passes it", () => {
    const stacked = withPriority({ ...game, stack: [{ ...item, id: 9, controllerId: opponent }] }, you);
    expect(attentionKey(stacked, canAnswer, null, false, false)).toBe("respond:9");
    expect(attentionKey(stacked, canAnswer, null, false, true)).toBeNull();
    expect(attentionKey(withPriority(stacked, opponent), canAnswer, null, false, false)).toBeNull();
    expect(
      attentionKey({ ...stacked, stack: [{ ...item, controllerId: you }] }, canAnswer, null, false, false),
    ).toBeNull();
  });

  it("a plain priority prompt with an empty stack is no occasion", () => {
    expect(attentionKey(withPriority(game, you), canAnswer, null, false, false)).toBeNull();
  });
});

describe("gameOverSound", () => {
  it("win, lose, nothing for a draw", () => {
    expect(gameOverSound("Sam", "Sam")).toBe("win");
    expect(gameOverSound("AI", "Sam")).toBe("lose");
    expect(gameOverSound(null, "Sam")).toBeNull();
  });
});

describe("sound settings", () => {
  it("on at a low volume at first, remembered, bad values ignored", () => {
    expect(loadSoundSettings()).toEqual(SOUND_DEFAULTS);
    saveSoundSettings({ on: false, volume: 70, muted: ["draw"] });
    expect(loadSoundSettings()).toEqual({ on: false, volume: 70, muted: ["draw"] });
    localStorage.setItem(SOUND_KEYS.volume, "loud");
    expect(loadSoundSettings().volume).toBe(SOUND_DEFAULTS.volume);
  });
});
