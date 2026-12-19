import type { ManaColor } from "@forge-table/protocol";
import { colorSlots } from "../../game/backgrounds.ts";

/** Colours of the drawn backgrounds. They all come from theme.css and are mixed by the browser (`color-mix`). */

export type Tone = "top" | "low" | "far" | "mid" | "near" | "light";

/** Width and height every background is drawn in. */
export const W = 1200;
export const H = 300;

export const tone = (color: ManaColor, t: Tone) => `var(--color-art-${color.toLowerCase()}-${t})`;
export const INK = "var(--color-art-ink)";
export const PAPER = "var(--color-art-paper)";
export const WHITE = "var(--color-art-white)";

/** `share` (0 to 1) of b in a. */
export function mix(a: string, b: string, share: number): string {
  const percent = Math.round(share * 100);
  if (percent <= 0 || a === b) return a;
  return percent >= 100 ? b : `color-mix(in srgb, ${a}, ${b} ${percent}%)`;
}

/** Lighter (above 0) or darker (below 0). */
export const shade = (color: string, by: number) =>
  by > 0 ? mix(color, WHITE, by) : mix(color, "var(--color-art-black)", -by);

/** The deck's colours, left to right; none = the neutral one. */
export const colorList = (colors: string) => colorSlots(colors).map((s) => s.color);

/** Sky at x; t = 0 at the top, 1 at the horizon. Neighbouring deck colours blend into each other. */
export function skyAt(colors: readonly ManaColor[], x: number, t: number): string {
  const last = colors.length - 1;
  const place = Math.min(last, Math.max(0, (x / W) * colors.length - 0.5));
  const i = Math.floor(place);
  const at = (n: number) => {
    const color = colors[Math.min(last, n)] ?? "C";
    return mix(tone(color, "top"), tone(color, "low"), t);
  };
  return mix(at(i), at(i + 1), place - i);
}
