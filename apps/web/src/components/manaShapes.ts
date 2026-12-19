import type { ManaColor } from "@forge-table/protocol";

/** Eight separate rays around the middle of the sun. */
const RAYS = Array.from({ length: 8 }, (_, i) => {
  const at = (r: number, degrees: number) => {
    const a = ((i * 45 + degrees) * Math.PI) / 180;
    return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`;
  };
  return `M${at(29, -13)}L${at(47, 0)}L${at(29, 13)}z`;
}).join("");

/** Our own simple shapes as paths in a 100 x 100 square, not the printed mana symbols (CLAUDE.md, section 10). */
export const SHAPES: Record<ManaColor, string> = {
  // Sun
  W: `M50 28a22 22 0 1 0 0.01 0z${RAYS}`,
  // Drop, with a highlight cut out
  U: "M50 5C62 27 80 43 80 63A30 30 0 0 1 20 63C20 43 38 27 50 5zM31 61C30 76 40 84 51 84C42 79 37 72 37 61z",
  // Skull
  B: "M50 8C25 8 10 24 10 45C10 58 16 66 26 71V86Q26 91 31 91H38V80H44V91H56V80H62V91H69Q74 91 74 86V71C84 66 90 58 90 45C90 24 75 8 50 8zM33 40a10 11 0 1 0 0.01 0zM67 40a10 11 0 1 0 0.01 0zM50 60l6 11H44z",
  // Flame, with an inner flame cut out
  R: "M54 4C58 24 82 38 82 64C82 83 68 96 50 96C32 96 18 83 18 64C18 50 26 42 32 30C35 38 38 42 43 44C49 33 46 17 54 4zM52 54C50 64 38 68 38 79C38 86 43 90 50 90C57 90 63 86 63 78C63 69 55 65 52 54z",
  // Fir
  G: "M50 4L72 34H62L80 60H67L88 86H56V97H44V86H12L33 60H20L38 34H28z",
  // Ring
  C: "M50 12a38 38 0 1 0 0.01 0zM50 28a22 22 0 1 0 0.01 0z",
};
