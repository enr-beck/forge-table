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
  "nouveau",
  "watercolor",
  "blueprint",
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
  /** Colours chosen by hand (phase 063) as letters in WUBRG order, "" = the neutral one; missing = the deck's. */
  readonly colors?: string;
}

/** The own setting: a look, or a style drawn at random for each game (phase 063). */
export interface BackgroundSetting extends Omit<BackgroundLook, "style"> {
  readonly style: BackgroundStyle | "random";
}
export const DEFAULT_LOOK: BackgroundLook = { style: "plain", motif: "landscape" };

/** Colours of the small pictures in the settings while there is no own deck on the table. */
export const SAMPLE_COLORS = "UR";

/** localStorage keys of the settings "Background style" and "Background motif". */
export const BACKGROUNDS_KEY = "forge-table.backgrounds";
export const BACKGROUND_MOTIF_KEY = "forge-table.backgroundMotif";
/** The colours as lower-case letters, "c" = the neutral one; missing = the deck's. */
export const BACKGROUND_COLORS_KEY = "forge-table.backgroundColors";

/** Until phase 028 one value held both: these two were motifs in the plain style. */
const OLD_MOTIFS: Readonly<Record<string, BackgroundMotif>> = { symbols: "large", pattern: "pattern" };

/** Anything missing or unknown (also "on" and "landscapes" from before) = the default. */
export function loadBackgroundsSetting(): BackgroundSetting {
  const style = readStored("local", BACKGROUNDS_KEY);
  const motif = readStored("local", BACKGROUND_MOTIF_KEY);
  const colors = parseColors(readStored("local", BACKGROUND_COLORS_KEY));
  return {
    style: style === "random" ? style : (BACKGROUND_STYLES.find((s) => s === style) ?? DEFAULT_LOOK.style),
    motif: BACKGROUND_MOTIFS.find((m) => m === motif) ?? OLD_MOTIFS[style ?? ""] ?? DEFAULT_LOOK.motif,
    ...(colors === null ? {} : { colors }),
  };
}

/**
 * The background of another player's half as the viewer draws it, after the setting "Opponent's half": what they
 * chose (phase 047, SeatState.background), or the viewer's own style and motif, also when they chose none (Forge's
 * AI) or this client does not know their choice. Colours chosen by hand stay with whoever chose them.
 */
export function seatLook(
  background: { readonly style: string; readonly motif: string } | null | undefined,
  own: BackgroundLook,
  half: OpponentHalf,
): BackgroundLook {
  const mine = { style: own.style, motif: own.motif };
  if (half === "off") return { ...mine, style: "off" };
  if (half === "mine" || !background) return mine;
  const style = BACKGROUND_STYLES.find((s) => s === background.style);
  const motif = parseMotif(background.motif);
  return style && motif ? { style, ...motif } : mine;
}

export function saveBackgroundsSetting({ style, motif, colors }: BackgroundSetting): void {
  writeStored("local", BACKGROUNDS_KEY, style);
  writeStored("local", BACKGROUND_MOTIF_KEY, motif);
  writeStored("local", BACKGROUND_COLORS_KEY, colors === undefined ? null : colorCode(colors));
}

const COLOR_ORDER = "WUBRG";

const colorCode = (colors: string) => (colors === "" ? "c" : colors.toLowerCase());

/** The colours of a code such as "ur", in WUBRG order and each once; null if it is none. */
function parseColors(code: string | null): string | null {
  if (code === "c") return "";
  if (code === null || !/^[wubrg]{1,5}$/.test(code)) return null;
  return Array.from(COLOR_ORDER)
    .filter((c) => code.includes(c.toLowerCase()))
    .join("");
}

/** Switches one colour (a letter of WUBRG) on or off. */
export function toggleColor(colors: string, color: string): string {
  return Array.from(COLOR_ORDER)
    .filter((c) => (c === color ? !colors.includes(c) : colors.includes(c)))
    .join("");
}

/**
 * The motif as it goes over the wire (setBackground, SeatState.background): with the colours chosen by hand behind
 * it, e.g. "pattern-ur". The gateway passes both ids on as they are, so this needs no field of its own.
 */
export const wireMotif = ({ motif, colors }: BackgroundLook) =>
  colors === undefined ? motif : `${motif}-${colorCode(colors)}`;

function parseMotif(id: string): Pick<BackgroundLook, "motif" | "colors"> | null {
  const [name, code, ...rest] = id.split("-");
  const motif = BACKGROUND_MOTIFS.find((m) => m === name);
  if (motif === undefined || rest.length > 0) return null;
  if (code === undefined) return { motif };
  const colors = parseColors(code);
  return colors === null ? null : { motif, colors };
}

const DRAWN_STYLES = BACKGROUND_STYLES.filter((s) => s !== "off");

/** Every drawn style once, in a random order: one after the other, so two games in a row never look the same. */
export function shuffledStyles(): BackgroundStyle[] {
  return DRAWN_STYLES.map((style) => ({ style, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ style }) => style);
}

/** Setting "Opponent's half" (phase 063): the background the opponent chose, the own one, or none. */
export const OPPONENT_HALVES = ["theirs", "mine", "off"] as const;
export type OpponentHalf = (typeof OPPONENT_HALVES)[number];
export const OPPONENT_HALF_KEY = "forge-table.backgroundOpponent";

export function toOpponentHalf(value: string | null): OpponentHalf | null {
  return OPPONENT_HALVES.find((h) => h === value) ?? null;
}

/** Never chosen: theirs, but none for players who had switched backgrounds off when that still meant both halves. */
export function loadOpponentHalf(): OpponentHalf {
  const stored = toOpponentHalf(readStored("local", OPPONENT_HALF_KEY));
  return stored ?? (readStored("local", BACKGROUNDS_KEY) === "off" ? "off" : "theirs");
}

export function saveOpponentHalf(half: OpponentHalf): void {
  writeStored("local", OPPONENT_HALF_KEY, half);
}

/** Setting "Blur" (phase 063) in percent of the strongest blur. */
export const BLUR_KEY = "forge-table.backgroundBlur";
export const BLUR_MAX = 100;
export const BLUR_STEP = 10;
const BLUR_MAX_PX = 12;

export function loadBlur(): number {
  const percent = Number(readStored("local", BLUR_KEY) ?? "0");
  return percent >= 0 && percent <= BLUR_MAX ? percent : 0;
}

export function saveBlur(percent: number): void {
  writeStored("local", BLUR_KEY, String(percent));
}

export const blurPx = (percent: number) => (percent / BLUR_MAX) * BLUR_MAX_PX;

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
