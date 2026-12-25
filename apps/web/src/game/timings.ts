import { storedNumber, writeStored } from "../net/storage.ts";

/** Wait before passing, so you see what is on the stack (above all the opponent's spells) before it resolves. */
export const AUTO_PASS_DELAY_MS = 1000;
/** Delay before the preview opens, so that moving the mouse across the table does not flash previews. */
export const PREVIEW_DELAY_MS = 350;
/** How long a notice stays if the player does nothing. */
export const NOTICE_MS = 2500;
/** Long enough to recognise a drawn card, short enough not to hold up the turn. */
export const DRAWN_MS = 1000;

/** Waiting times the player can change (phase 063), in ms. */
export interface Timings {
  /** Before the client passes for you or ends your main phase (useAutoPass). */
  readonly autoPass: number;
  /** Before the large card preview opens (CardImages.tsx). */
  readonly preview: number;
  /** How long "Your turn" and "You have priority" stay at the table; 0 = they do not show. */
  readonly notice: number;
  /** How long a card you drew stays large on its way into your hand (DrawnCards.tsx). */
  readonly drawn: number;
}

export const TIMING_DEFAULTS: Timings = {
  autoPass: AUTO_PASS_DELAY_MS,
  preview: PREVIEW_DELAY_MS,
  notice: NOTICE_MS,
  drawn: DRAWN_MS,
};

/** Smallest and largest value and the step of each slider. */
export const TIMING_RANGES: Readonly<Record<keyof Timings, { min: number; max: number; step: number }>> = {
  autoPass: { min: 250, max: 5000, step: 250 },
  preview: { min: 0, max: 1500, step: 50 },
  notice: { min: 0, max: 6000, step: 500 },
  drawn: { min: 250, max: 4000, step: 250 },
};

/** localStorage keys (ms; missing or unusable = default). */
export const TIMING_KEYS: Readonly<Record<keyof Timings, string>> = {
  autoPass: "forge-table.autoPassDelay",
  preview: "forge-table.previewDelay",
  notice: "forge-table.noticeTime",
  drawn: "forge-table.drawnTime",
};

function load(name: keyof Timings): number {
  const { min, max } = TIMING_RANGES[name];
  return storedNumber(TIMING_KEYS[name], min, max, TIMING_DEFAULTS[name]);
}

export function loadTimings(): Timings {
  return { autoPass: load("autoPass"), preview: load("preview"), notice: load("notice"), drawn: load("drawn") };
}

/** Writes down only what was changed since `before`, so that the others keep following the defaults. */
export function saveTimings(next: Timings, before: Timings): void {
  for (const name of ["autoPass", "preview", "notice", "drawn"] as const) {
    if (next[name] !== before[name]) writeStored("local", TIMING_KEYS[name], String(next[name]));
  }
}
