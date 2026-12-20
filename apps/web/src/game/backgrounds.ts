import type { ManaColor } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Table backgrounds (phase 011). Which colours a player shows comes from the gateway (PlayerState.colors);
 * here they are only laid out.
 */

export const BACKGROUND_STYLES = [
  "plain",
  "woodblock",
  "pixels",
  "map",
  "glass",
  "stars",
  "papercut",
  "manuscript",
  "off",
] as const;
export type BackgroundStyle = (typeof BACKGROUND_STYLES)[number];

/** What is drawn, in any of the styles: a landscape, one large mana sign per colour, or many small ones. */
export const BACKGROUND_MOTIFS = ["landscape", "large", "pattern"] as const;
export type BackgroundMotif = (typeof BACKGROUND_MOTIFS)[number];
export type SignMotif = Exclude<BackgroundMotif, "landscape">;

export interface BackgroundLook {
  readonly style: BackgroundStyle;
  readonly motif: BackgroundMotif;
}
export const DEFAULT_LOOK: BackgroundLook = { style: "plain", motif: "landscape" };

/** Colours of the small pictures in the settings while there is no own deck on the table. */
export const SAMPLE_COLORS = "UR";

/** localStorage keys of the settings "Background style" and "Background motif". */
export const BACKGROUNDS_KEY = "forge-table.backgrounds";
export const BACKGROUND_MOTIF_KEY = "forge-table.backgroundMotif";

/** Until phase 028 one value held both: these two were motifs in the plain style. */
const OLD_MOTIFS: Readonly<Record<string, BackgroundMotif>> = { symbols: "large", pattern: "pattern" };

/** Anything missing or unknown (also "on" and "landscapes" from before) = the default. */
export function loadBackgroundsSetting(): BackgroundLook {
  const style = readStored("local", BACKGROUNDS_KEY);
  const motif = readStored("local", BACKGROUND_MOTIF_KEY);
  return {
    style: BACKGROUND_STYLES.find((s) => s === style) ?? DEFAULT_LOOK.style,
    motif: BACKGROUND_MOTIFS.find((m) => m === motif) ?? OLD_MOTIFS[style ?? ""] ?? DEFAULT_LOOK.motif,
  };
}

/**
 * The background another player chose (phase 047, SeatState.background) as the viewer draws it: the viewer's own
 * setting when that is "off" (decoration switched off counts for the whole table), when the player chose none, or
 * when this client does not know the style or motif.
 */
export function seatLook(
  background: { readonly style: string; readonly motif: string } | null | undefined,
  own: BackgroundLook,
): BackgroundLook {
  if (own.style === "off" || !background) return own;
  const style = BACKGROUND_STYLES.find((s) => s === background.style);
  const motif = BACKGROUND_MOTIFS.find((m) => m === background.motif);
  return style && motif ? { style, motif } : own;
}

export function saveBackgroundsSetting({ style, motif }: BackgroundLook): void {
  writeStored("local", BACKGROUNDS_KEY, style);
  writeStored("local", BACKGROUND_MOTIF_KEY, motif);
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
