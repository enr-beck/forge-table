import type { GameEventEntry, GameState } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";
import type { ButtonsState, OpenRequest } from "./reducer.ts";

/**
 * Sounds at the table (phase 049). The client only decides which sound belongs to what it was told: Forge's game
 * events (server message gameEvents) and today's messages (turn, prompts, questions, game over).
 */
export type SoundKind =
  /** Your turn has begun. */
  | "yourTurn"
  /** The turn passed to an opponent. */
  | "theirTurn"
  /** Forge waits for you (a question, blockers, an opponent's spell to respond to) while you were not looking. */
  | "attention"
  | "draw"
  | "damageYou"
  | "damageThem"
  | "combatDamageYou"
  | "combatDamageThem"
  | "countered"
  | "win"
  | "lose";

/** What the settings switch on and off one by one (phase 062), each with the sound to hear when it is switched on. */
export const SOUND_GROUPS = ["yourTurn", "theirTurn", "attention", "draw", "damage", "countered", "gameOver"] as const;
export type SoundGroup = (typeof SOUND_GROUPS)[number];

const GROUP_OF: Readonly<Record<SoundKind, SoundGroup>> = {
  yourTurn: "yourTurn",
  theirTurn: "theirTurn",
  attention: "attention",
  draw: "draw",
  damageYou: "damage",
  damageThem: "damage",
  combatDamageYou: "damage",
  combatDamageThem: "damage",
  countered: "countered",
  win: "gameOver",
  lose: "gameOver",
};

export const SAMPLE_SOUND: Readonly<Record<SoundGroup, SoundKind>> = {
  yourTurn: "yourTurn",
  theirTurn: "theirTurn",
  attention: "attention",
  draw: "draw",
  damage: "damageThem",
  countered: "countered",
  gameOver: "win",
};

/** Whether the settings let this sound be heard. */
export const isAudible = (settings: SoundSettings, kind: SoundKind) =>
  settings.on && settings.volume > 0 && !settings.muted.includes(GROUP_OF[kind]);

/** The sounds for one batch of Forge's game events; each kind once (the player hears one draw for seven cards). */
export function soundsForEvents(events: readonly GameEventEntry[], youId: number | null): SoundKind[] {
  const out = new Set<SoundKind>();
  for (const e of events) {
    const you = e.playerId === youId;
    switch (e.kind) {
      case "draw":
        out.add("draw");
        break;
      case "damage":
        out.add(you ? "damageYou" : "damageThem");
        break;
      case "combatDamage":
        out.add(you ? "combatDamageYou" : "combatDamageThem");
        break;
      case "countered":
        out.add("countered");
        break;
    }
  }
  return [...out];
}

/** Sounds of one kind closer together than this are played once (ms). */
export const MERGE_MS = 250;

/** Lets a kind through at most once per MERGE_MS. */
export class SoundMerger {
  private readonly last = new Map<SoundKind, number>();

  admit(kind: SoundKind, now: number): boolean {
    const before = this.last.get(kind);
    if (before !== undefined && now - before < MERGE_MS) return false;
    this.last.set(kind, now);
    return true;
  }
}

/**
 * The occasion for a turn sound, with a key that changes once per turn, or null: yourTurn when your turn begins,
 * theirTurn when an opponent's does.
 */
export function turnSound(game: GameState): { readonly kind: SoundKind; readonly key: string } | null {
  if (game.turn <= 0 || game.activePlayerId === null || game.youId === null || game.gameOver) return null;
  return { kind: game.activePlayerId === game.youId ? "yourTurn" : "theirTurn", key: `turn:${game.turn}` };
}

/**
 * A key for each time Forge waits for a decision of yours that the client does not answer itself, or null:
 * a question (dialog), blockers to declare, a yes/no or mulligan question, or priority while an opponent's spell or
 * ability is on top of the stack (unless auto-pass is about to pass). The attention sound plays once per key, and
 * only when the player has not been active in the tab for a moment (see useGameSounds).
 */
export function attentionKey(
  game: GameState,
  buttons: ButtonsState | null,
  request: OpenRequest | null,
  answeredByClient: boolean,
  autoPassing: boolean,
): string | null {
  if (game.gameOver) return null;
  if (request !== null && !request.submitted && !answeredByClient) return `request:${request.requestId}`;
  const canAnswer = buttons !== null && (buttons.okEnabled || buttons.cancelEnabled);
  if (canAnswer && buttons.block) return `block:${game.turn}`;
  if (canAnswer && (buttons.question || buttons.mulligan !== null)) return `question:${game.turn}:${game.phase}`;
  const me = game.players.find((p) => p.id === game.youId);
  const top = game.stack[0];
  if (canAnswer && !autoPassing && me?.hasPriority && top !== undefined && top.controllerId !== game.youId) {
    return `respond:${top.id}`;
  }
  return null;
}

/** The sound for the end of a game, from the winner's name (null = draw: no sound). */
export function gameOverSound(winner: string | null, youName: string | null): SoundKind | null {
  if (winner === null || youName === null) return null;
  return winner === youName ? "win" : "lose";
}

// ------------------------------------------------------------------ setting

/** Setting "Sounds": on or off and how loud, remembered by the browser. On at first, at a low volume. */
export interface SoundSettings {
  readonly on: boolean;
  /** 0–100 percent. */
  readonly volume: number;
  /** Sounds switched off one by one (phase 062). */
  readonly muted: readonly SoundGroup[];
}

export const SOUND_DEFAULTS: SoundSettings = { on: true, volume: 30, muted: [] };
export const SOUND_VOLUME_STEP = 10;
export const SOUND_KEYS = {
  on: "forge-table.sounds",
  volume: "forge-table.soundVolume",
  muted: "forge-table.soundsMuted",
} as const;

export function loadSoundSettings(): SoundSettings {
  const on = readStored("local", SOUND_KEYS.on);
  const raw = readStored("local", SOUND_KEYS.volume);
  const muted = (readStored("local", SOUND_KEYS.muted) ?? "").split(",");
  const volume = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return {
    on: on === null ? SOUND_DEFAULTS.on : on === "on",
    volume: volume >= 0 && volume <= 100 ? volume : SOUND_DEFAULTS.volume,
    muted: SOUND_GROUPS.filter((g) => muted.includes(g)),
  };
}

export function saveSoundSettings(settings: SoundSettings): void {
  writeStored("local", SOUND_KEYS.on, settings.on ? "on" : "off");
  writeStored("local", SOUND_KEYS.volume, String(settings.volume));
  writeStored("local", SOUND_KEYS.muted, settings.muted.join(","));
}
