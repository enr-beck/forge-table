/** A fir tree: x = middle, y = foot, h = height. */
export function fir(x: number, y: number, h: number): string {
  const w = h * 0.2;
  return (
    `M${x} ${y - h}l${w * 0.6} ${h * 0.36}h${-w * 0.25}l${w * 0.45} ${h * 0.3}h${-w * 0.25}l${w * 0.5} ${h * 0.34}` +
    `h${-w * 2.1}l${w * 0.5} ${-h * 0.34}h${-w * 0.25}l${w * 0.45} ${-h * 0.3}h${-w * 0.25}z`
  );
}

/** A row of firs over the whole width. */
export function firs(y: number, h: number, step: number, draw = fir): string {
  let path = "";
  for (let i = 0, x = -5; x < 610; i++, x += step) {
    path += draw(x + ((i * 37) % 11) - 5, y + ((i * 53) % 9), h * (0.75 + ((i * 29) % 10) / 20));
  }
  return path;
}

/** The snow on the same fir: a cap on top and a strip on the edge of each lower tier. */
export function firSnow(x: number, y: number, h: number): string {
  const w = h * 0.2;
  const shape = (points: readonly (readonly [number, number])[], side = 1) =>
    `M${points.map(([dx, up]) => `${(x + side * dx * w).toFixed(1)} ${(y - up * h).toFixed(1)}`).join("L")}z`;
  const sides = [MIDDLE_SNOW, LOWER_SNOW].map((tier) => shape(tier) + shape(tier, -1));
  return shape(TOP_SNOW) + sides.join("");
}

/** Sideways in half widths of the fir, upwards in heights. */
const TOP_SNOW = [
  [0, 1],
  [0.6, 0.64],
  [0.38, 0.7],
  [0.2, 0.64],
  [0, 0.72],
  [-0.2, 0.64],
  [-0.38, 0.7],
  [-0.6, 0.64],
] as const;
const MIDDLE_SNOW = [
  [0.35, 0.64],
  [0.8, 0.34],
  [0.62, 0.38],
  [0.5, 0.45],
  [0.4, 0.47],
  [0.3, 0.58],
] as const;
const LOWER_SNOW = [
  [0.55, 0.34],
  [1.05, 0],
  [0.86, 0.04],
  [0.72, 0.12],
  [0.6, 0.15],
  [0.48, 0.28],
] as const;
