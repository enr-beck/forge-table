import type { ManaColor } from "@forge-table/protocol";
import { H, W, type Tone } from "./paint.ts";

/** Shapes the drawn backgrounds share. Everything "random" has a fixed seed: the same picture every time. */

export type Point = readonly [x: number, y: number];

export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const round = (n: number) => Math.round(n * 10) / 10;

/** SVG path data of a closed polygon. */
export const polygon = (points: readonly Point[]) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}z`;

/** A gently rolling line. */
export const wave =
  (base: number, height: number, length: number, phase = 0) =>
  (x: number) =>
    base + height * Math.sin(x / length + phase) + height * 0.45 * Math.sin((x / length) * 2.3 + phase * 2);

/** Everything below a line, down to the lower edge. */
export function ground(line: (x: number) => number, from = 0, to = W): Point[] {
  const points: Point[] = [];
  for (let x = from; x <= to; x += 20) points.push([x, line(x)]);
  return [...points, [to, H], [from, H]];
}

/** The outline to draw for a part: a bank that starts inside the picture slopes down instead of ending in a step. */
export function bankSlope({ kind, points }: Part): readonly Point[] {
  const [x, y] = points.at(-1) ?? [0, 0];
  return kind === "ground" && x > 0 ? [...points.slice(0, -1), [x - 110, y]] : points;
}

function ridge(base: number, height: number, step: number, seed: number): Point[] {
  const r = random(seed);
  const points: Point[] = [];
  let peak = false;
  for (let x = -20; x <= W + step; x += step * (0.7 + r() * 0.6)) {
    points.push([x, base - (peak ? height * (0.55 + r() * 0.45) : height * r() * 0.3)]);
    peak = !peak;
  }
  return [...points, [W + 80, H], [-20, H]];
}

/** A bare tree: one tapered piece per branch. */
export function deadTree(x: number, y: number, length: number, width: number, seed: number): Point[][] {
  const r = random(seed);
  const pieces: Point[][] = [];
  const grow = (x1: number, y1: number, len: number, angle: number, w: number, depth: number) => {
    const a = angle + (r() - 0.5) * 0.25;
    const x2 = x1 + Math.cos(a) * len;
    const y2 = y1 + Math.sin(a) * len;
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const w2 = w * 0.62;
    pieces.push([
      [x1 + nx * w, y1 + ny * w],
      [x2 + nx * w2, y2 + ny * w2],
      [x2 - nx * w2, y2 - ny * w2],
      [x1 - nx * w, y1 - ny * w],
    ]);
    if (depth >= 4) return;
    grow(x2, y2, len * 0.72, a - 0.35 - r() * 0.35, w2, depth + 1);
    grow(x2, y2, len * 0.66, a + 0.35 + r() * 0.4, w2 * 0.85, depth + 1);
  };
  grow(x, y, length, -Math.PI / 2, width, 0);
  return pieces;
}

export interface Part {
  readonly color: ManaColor;
  readonly tone: Tone;
  readonly points: readonly Point[];
  readonly kind: "ground" | "rock" | "field" | "water" | "mist" | "tree" | "trunk" | "branch" | "lava";
  /** Size of the glass panes in this part (StainedGlass). */
  readonly pane?: number;
  /** Trees and the volcano: the light comes from the left of this x. */
  readonly axis?: number;
}

export interface Scene {
  /** From back to front. */
  readonly parts: readonly Part[];
  readonly sun: { readonly x: number; readonly y: number; readonly radius: number; readonly color: ManaColor };
}

type Add = (
  color: ManaColor,
  t: Tone,
  kind: Part["kind"],
  points: readonly Point[],
  more?: { pane?: number; axis?: number },
) => void;

/**
 * The landscape behind the stained glass and the pixel art: every colour adds its own parts (fields, lake, dead
 * trees on the left, volcano, firs on the right). A deck with one colour gets them over the whole width.
 */
export function landscape(colors: readonly ManaColor[]): Scene {
  const has = (color: ManaColor) => colors.includes(color);
  const only = colors.length === 1 ? colors[0] : undefined;
  const wide = only !== undefined;
  const parts: Part[] = [];
  const add: Add = (color, t, kind, points, more = {}) => parts.push({ color, tone: t, kind, points, ...more });

  add(only ?? "C", "far", "ground", ground(wave(192, 14, 130)), { pane: 88 });
  if (has("R")) addMountains(add);
  if (has("W")) {
    add("W", "far", "field", ground(wave(200, 10, 150, 1)), { pane: 100 });
    add("W", "mid", "field", ground(wave(228, 10, 170, 2)), { pane: 94 });
    add("W", "near", "field", ground(wave(262, 9, 190, 3)), { pane: 88 });
  }
  if (has("U")) addSea(add, wide);
  if (has("G")) addFirs(add, wide);
  if (has("B")) addSwamp(add, wide);
  if (has("C")) addStones(add);

  if (has("W")) return { parts, sun: { x: 390, y: 105, radius: 44, color: "W" } };
  // The volcano of a red deck needs the middle for itself.
  return { parts, sun: { x: only === "R" ? 250 : 390, y: 78, radius: 26, color: only ?? "C" } };
}

function addMountains(add: Add) {
  add("R", "far", "rock", ridge(215, 95, 62, 4), { pane: 76 });
  const cone: Point[] = [
    [430, 240],
    [520, 160],
    [575, 104],
    [612, 62],
    [628, 70],
    [644, 63],
    [660, 71],
    [700, 112],
    [755, 168],
    [860, 240],
    [860, 300],
    [430, 300],
  ];
  add("R", "mid", "rock", cone, { pane: 56, axis: 636 });
  add("R", "light", "lava", [
    [612, 62],
    [628, 71],
    [644, 64],
    [660, 71],
    [648, 104],
    [660, 132],
    [640, 168],
    [650, 205],
    [632, 170],
    [638, 138],
    [622, 104],
  ]);
  add("R", "near", "rock", ridge(262, 38, 70, 9), { pane: 70 });
}

function addSea(add: Add, wide: boolean) {
  if (wide) {
    const left: Point[] = [
      [170, 216],
      [205, 150],
      [228, 170],
      [262, 104],
      [300, 160],
      [322, 146],
      [366, 216],
    ];
    const right: Point[] = [
      [860, 216],
      [890, 176],
      [910, 188],
      [945, 138],
      [985, 216],
    ];
    add("U", "far", "rock", left, { pane: 52 });
    add("U", "far", "rock", right, { pane: 52 });
  }
  const shore = ground(() => 214);
  const surf = ground((x) => 278 - 9 * Math.abs(Math.sin(x / 38)));
  add("U", "mid", "water", shore, { pane: 70 });
  add("U", "near", "water", surf, { pane: 64 });
}

function addFirs(add: Add, wide: boolean) {
  const r = random(7);
  const fir = (x: number, foot: number, height: number, t: Tone) => {
    const half = height * 0.04;
    add("G", "near", "trunk", [
      [x - half, foot],
      [x + half, foot],
      [x + half, foot - height * 0.15],
      [x - half, foot - height * 0.15],
    ]);
    for (let i = 0; i < 4; i++) {
      const y = foot - height * (0.08 + i * 0.2);
      const w = height * 0.36 * (1 - i * 0.2);
      const branches: Point[] = [
        [x, y - height * 0.38],
        [x + w, y],
        [x + w * 0.4, y - height * 0.035],
        [x, y + height * 0.015],
        [x - w * 0.4, y - height * 0.035],
        [x - w, y],
      ];
      add("G", t, "tree", branches, { axis: x });
    }
  };
  // Beside other colours the bank rises to the right.
  const bank = (x: number) => (wide ? 6 * Math.sin(x / 110) : Math.max(0, (930 - x) * 0.16));
  for (const [base, height, step, t, inset] of [
    [228, 85, 46, "far", 0],
    [250, 125, 74, "mid", 50],
    [274, 185, 120, "near", 110],
  ] as const) {
    const from = wide ? -20 : 690 + inset;
    const line = (x: number) => base + bank(x);
    add("G", t, "ground", ground(line, from), { pane: 76 });
    for (let x = from + 30; x < W + 20; x += step * (0.75 + r() * 0.5)) {
      const clearing = wide && t === "near" && x > 330 && x < 850;
      if (!clearing) fir(x, line(x) + 10, height * (0.75 + r() * 0.45), t);
    }
  }
}

function addSwamp(add: Add, wide: boolean) {
  const to = wide ? W : 600;
  const tree = (x: number, y: number, length: number, width: number, seed: number, t: Tone) => {
    for (const piece of deadTree(x, y, length, width, seed)) add("B", t, "branch", piece);
  };
  const back = (x: number) => (wide ? 224 + 7 * Math.sin(x / 90) : 222 + Math.max(0, (x - 200) * 0.2));
  const front = (x: number) => (wide ? 270 : 262 + Math.max(0, (x - 250) * 0.12)) + 6 * Math.sin(x / 70);
  add("B", "mid", "mist", ground(back, 0, to), { pane: 74 });
  tree(440, 262, 40, 4, 3, "mid");
  tree(90, 262, 44, 5, 21, "mid");
  if (wide) {
    tree(700, 250, 44, 5, 14, "mid");
    tree(930, 290, 66, 9, 8, "near");
  }
  tree(255, 292, 66, 10, 5, "near");
  add("B", "near", "ground", ground(front, 0, to), { pane: 72 });
}

/** Colourless, or nothing seen yet: standing stones on a bare plain. */
function addStones(add: Add) {
  for (const [x, width, height, lean] of [
    [480, 20, 92, -3],
    [545, 24, 124, 2],
    [625, 22, 104, -2],
    [690, 18, 66, 4],
  ] as const) {
    const stone: Point[] = [
      [x, 262],
      [x + lean + 3, 262 - height],
      [x + lean + width, 256 - height],
      [x + width + 8, 262],
    ];
    add("C", "mid", "rock", stone, { pane: 40 });
  }
  add("C", "near", "ground", ground(wave(252, 6, 140)), { pane: 76 });
}
