import type { ManaColor } from "@forge-table/protocol";
import { SHAPES } from "../manaShapes.ts";
import type { SignMotif } from "../../game/backgrounds.ts";
import { W } from "./paint.ts";
import { polygon, type Point } from "./shapes.ts";

/** Mana signs for the drawn backgrounds: where they stand, and their outlines. */

export interface SignProps {
  readonly colors: string;
  readonly motif: SignMotif;
}

export interface Sign {
  readonly color: ManaColor;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly turn: number;
}

const TURNS = [-12, 9, -5, 14, 4];
const STEP_X = 80;
const STEP_Y = 60;

/** One large sign per colour side by side, or small ones in staggered rows with the colours mixed. */
export function placeSigns(colors: readonly ManaColor[], motif: SignMotif): Sign[] {
  const n = colors.length;
  if (motif === "large") {
    // Narrow halves cut off the sides of the picture: the signs keep away from them.
    const share = 940 / n;
    return colors.map((color, i) => ({
      color,
      x: 130 + (i + 0.5) * share,
      y: 150,
      size: Math.min(200, share * 0.9),
      turn: 0,
    }));
  }
  const shift = n > 2 ? 2 : 0;
  return Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: W / STEP_X + 1 }, (_, column) => ({
      color: colors[(column + shift * row) % n] ?? "C",
      x: (column + (row % 2) / 2) * STEP_X,
      y: (row + 0.5) * STEP_Y,
      size: 40,
      turn: TURNS[(row * 2 + column) % TURNS.length] ?? 0,
    })),
  ).flat();
}

/** The outline of a sign as polygons around 0,0. Holes are polygons of their own (fill rule "evenodd"). */
export function signOutline(color: ManaColor, size: number): Point[][] {
  return flatten(SHAPES[color]).map((ring) =>
    ring.map(([x, y]): Point => [((x - 50) * size) / 100, ((y - 50) * size) / 100]),
  );
}

export const signPath = (color: ManaColor, size: number) => signOutline(color, size).map(polygon).join("");

const STEPS = 10;

/** Turns the path commands used in manaShapes.ts into polygons. */
function flatten(d: string): Point[][] {
  const rings: Point[][] = [];
  let ring: Point[] = [];
  let [x, y] = [0, 0];
  const to = (nextX: number, nextY: number) => {
    [x, y] = [nextX, nextY];
    ring.push([x, y]);
  };
  for (const [, command = "", rest = ""] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const numbers = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const at = (i: number) => numbers[i] ?? 0;
    if (command === "M") {
      ring = [];
      rings.push(ring);
      to(at(0), at(1));
    } else if (command === "H") to(at(0), y);
    else if (command === "V") to(x, at(0));
    else if (command === "L") for (let i = 0; i < numbers.length; i += 2) to(at(i), at(i + 1));
    else if (command === "l") for (let i = 0; i < numbers.length; i += 2) to(x + at(i), y + at(i + 1));
    else if (command === "Q") {
      const [x0, y0] = [x, y];
      for (let s = 1; s <= STEPS; s++) {
        const t = s / STEPS;
        const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        to(a * x0 + b * at(0) + c * at(2), a * y0 + b * at(1) + c * at(3));
      }
    } else if (command === "C") {
      for (let i = 0; i < numbers.length; i += 6) {
        const [x0, y0] = [x, y];
        for (let s = 1; s <= STEPS; s++) {
          const t = s / STEPS;
          const [a, b, c, e] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
          to(
            a * x0 + b * at(i) + c * at(i + 2) + e * at(i + 4),
            a * y0 + b * at(i + 1) + c * at(i + 3) + e * at(i + 5),
          );
        }
      }
    } else if (command === "a") {
      // Only whole circles, starting at their highest point.
      const [x0, y0, rx, ry] = [x, y, at(0), at(1)];
      for (let s = 1; s < 4 * STEPS; s++) {
        const angle = (s * Math.PI) / (2 * STEPS);
        to(x0 - Math.sin(angle) * rx, y0 + ry - Math.cos(angle) * ry);
      }
    } else if (command === "A") {
      // Only the lower half of a circle, from right to left.
      const [x0, y0, r] = [x, y, at(0)];
      for (let s = 1; s <= 2 * STEPS; s++) {
        const angle = (s * Math.PI) / (2 * STEPS);
        to(x0 - r + Math.cos(angle) * r, y0 + Math.sin(angle) * r);
      }
    }
  }
  return rings;
}
