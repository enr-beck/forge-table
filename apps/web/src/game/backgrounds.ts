import type { ManaColor } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Table backgrounds (phase 011). Which colours a player shows comes from the gateway (PlayerState.colors);
 * here they are only laid out.
 */

export const BACKGROUND_STYLES = [
  "landscapes",
  "woodblock",
  "pixels",
  "map",
  "glass",
  "symbols",
  "pattern",
  "off",
] as const;
export type BackgroundStyle = (typeof BACKGROUND_STYLES)[number];

/** localStorage key of the "Backgrounds" setting. Missing, or "on" from 0.1.0 = landscapes. */
export const BACKGROUNDS_KEY = "forge-table.backgrounds";

export function parseBackgroundStyle(value: string | null): BackgroundStyle {
  return BACKGROUND_STYLES.find((s) => s === value) ?? "landscapes";
}

export function loadBackgroundsSetting(): BackgroundStyle {
  return parseBackgroundStyle(readStored("local", BACKGROUNDS_KEY));
}

export function saveBackgroundsSetting(style: BackgroundStyle): void {
  writeStored("local", BACKGROUNDS_KEY, style);
}

/** Setting "Background brightness" in percent: in the middle the normal shade lies over the picture, at 100 none. */
export const BRIGHTNESS_KEY = "forge-table.backgroundBrightness";
export const BRIGHTNESS_DEFAULT = 50;
export const BRIGHTNESS_MAX = 100;
export const BRIGHTNESS_STEP = 5;

/** The saved percentage, or the default if there is none (or it is unusable). */
export function loadBrightness(): number {
  const raw = readStored("local", BRIGHTNESS_KEY);
  const percent = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return percent >= 0 && percent <= BRIGHTNESS_MAX ? percent : BRIGHTNESS_DEFAULT;
}

export function saveBrightness(percent: number): void {
  writeStored("local", BRIGHTNESS_KEY, String(percent));
}

/** Opacity of the normal shade, and of the extra one for pictures darker than normal (app.css, .table-bg). */
export function brightnessShades(percent: number): { shade: number; dim: number } {
  const step = (percent - BRIGHTNESS_DEFAULT) / BRIGHTNESS_DEFAULT;
  return step >= 0 ? { shade: 1 - step, dim: 0 } : { shade: 1, dim: -0.8 * step };
}

export interface ColorSlot {
  readonly color: ManaColor;
  /** Left edge and middle of the colour's share of the half, in percent. */
  readonly left: number;
  readonly center: number;
}

/** An equal share of the width per colour letter; "" (colourless, or nothing seen yet) = the neutral one. */
export function colorSlots(colors: string): ColorSlot[] {
  const list = (colors === "" ? ["C"] : Array.from(colors)) as ManaColor[];
  const step = 100 / list.length;
  return list.map((color, i) => ({ color, left: i * step, center: (i + 0.5) * step }));
}

/** Distance of the signs in a row and of the rows in the pattern, in px. */
const PATTERN_STEP_X = 96;
const PATTERN_STEP_Y = 76;
/** Slight turns, so that the pattern looks less like a grid. */
const PATTERN_TURNS = [-12, 9, -5, 14, 4];

export interface PatternSign {
  readonly color: ManaColor;
  readonly x: number;
  readonly y: number;
  readonly turn: number;
}

/**
 * The part of the pattern that repeats: every row is moved by half a step and starts with another colour,
 * so from three colours on no sign is next to one of its own colour.
 */
export function patternTile(colors: string): { width: number; height: number; signs: PatternSign[] } {
  const list = colorSlots(colors).map((s) => s.color);
  const n = list.length;
  const rows = 2 * n;
  const shift = n > 2 ? 2 : 0;
  const signs = Array.from({ length: rows }, (_, row) =>
    list.map((_, column) => ({
      color: list[(column + shift * row) % n] ?? "C",
      x: (((column + row / 2) % n) + 0.25) * PATTERN_STEP_X,
      y: (row + 0.5) * PATTERN_STEP_Y,
      turn: PATTERN_TURNS[(row * 2 + column) % PATTERN_TURNS.length] ?? 0,
    })),
  ).flat();
  return { width: n * PATTERN_STEP_X, height: rows * PATTERN_STEP_Y, signs };
}
