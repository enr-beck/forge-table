import type { ManaColor } from "@forge-table/protocol";
import { H, W, WHITE, colorList, mix, shade, skyAt, tone } from "./paint.ts";
import { landscape, random, type Part, type Scene } from "./shapes.ts";
import { placeSigns, signOutline, type SignProps } from "./signs.ts";

/** Size of a pixel in the units of the landscape, and the picture's size in pixels. */
const CELL = 4;
const COLUMNS = W / CELL;
const ROWS = H / CELL;

/** The landscape in coarse pixels, with dithering as in old games. */
export function PixelArt({ colors }: { colors: string }) {
  return (
    <svg
      className="art"
      viewBox={`0 0 ${COLUMNS} ${ROWS}`}
      preserveAspectRatio="xMidYMax slice"
      shapeRendering="crispEdges"
    >
      {[...runs(paint(colorList(colors)))].map(([color, d]) => (
        <path key={color} d={d} fill={color} />
      ))}
    </svg>
  );
}

/** One path per colour: pixels of the same colour side by side become one rectangle. */
function runs(pixels: readonly string[]): Map<string, string> {
  const paths = new Map<string, string>();
  for (let y = 0; y < ROWS; y++) {
    let x = 0;
    while (x < COLUMNS) {
      const color = pixels[y * COLUMNS + x] ?? "";
      let end = x + 1;
      while (end < COLUMNS && pixels[y * COLUMNS + end] === color) end++;
      paths.set(color, `${paths.get(color) ?? ""}M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  }
  return paths;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered dithering: a threshold between 0 and 1 for each place of a 4 × 4 grid. */
const threshold = (x: number, y: number) => ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;

/** The picture row by row, one colour per pixel. */
function paint(colors: readonly ManaColor[]): string[] {
  const scene = landscape(colors);
  const pixels = sky(colors);
  if (!colors.includes("W")) addStars(pixels);
  addSun(pixels, scene.sun);
  addCloud(pixels, 26, 12, 30);
  addCloud(pixels, 128, 8, 22);
  addCloud(pixels, 176, 17, 36);
  addCloud(pixels, 252, 10, 26);
  for (const part of scene.parts) fillPart(pixels, part);
  return pixels;
}

function sky(colors: readonly ManaColor[]): string[] {
  const steps = 7;
  const bands = colors.length * 4;
  const known = new Map<number, string>();
  return Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const x = i % COLUMNS;
    const y = Math.floor(i / COLUMNS);
    const limit = threshold(x, y);
    const step = Math.min(steps, Math.floor(Math.min(1, y / 54) * steps + 1 - limit));
    const band = Math.floor((x / COLUMNS) * bands + limit);
    const key = band * 100 + step;
    const color = known.get(key) ?? skyAt(colors, (band / bands) * W, step / steps);
    known.set(key, color);
    return color;
  });
}

/** Mixes a colour into one pixel; outside the picture nothing happens. */
function blend(pixels: string[], x: number, y: number, color: string, share: number) {
  const old = x >= 0 && x < COLUMNS ? pixels[y * COLUMNS + x] : undefined;
  if (old !== undefined) pixels[y * COLUMNS + x] = mix(old, color, share);
}

function addStars(pixels: string[]) {
  const r = random(5);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(r() * COLUMNS);
    const y = Math.floor(r() * 30);
    blend(pixels, x, y, WHITE, r() < 0.5 ? 0.4 : 0.7);
  }
}

function addSun(pixels: string[], { x, y, radius, color }: Scene["sun"]) {
  const light = tone(color, "light");
  const size = radius / CELL;
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const distance = Math.hypot(column - x / CELL, row - y / CELL);
      if (distance < size) {
        const rim = distance >= size * 0.78 && row >= y / CELL;
        pixels[row * COLUMNS + column] = rim ? mix(light, tone(color, "low"), 0.35) : light;
      } else if ((1 - (distance - size) / (size * 1.2)) * 0.6 > threshold(column, row)) {
        blend(pixels, column, row, light, 0.32);
      }
    }
  }
}

function addCloud(pixels: string[], x: number, y: number, length: number) {
  const row = (from: number, to: number, down: number, share: number) => {
    for (let i = from; i < to; i++) blend(pixels, x + i, y + down, WHITE, share);
  };
  row(Math.ceil(length * 0.26), Math.floor(length * 0.65), 0, 0.34);
  row(0, length, 1, 0.2);
  row(3, length - 4, 2, 0.2);
}

/** Fills a polygon row by row; `depth` counts the pixels below its upper edge, for light on the edges. */
function fillPart(pixels: string[], part: Part) {
  const points = part.points.map(([x, y]) => [x / CELL, y / CELL] as const);
  const ys = points.map(([, y]) => y);
  const bottom = Math.min(ROWS, Math.max(...ys) + 1);
  const depths = new Map<number, number>();
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < bottom; y++) {
    const middle = y + 0.5;
    const edges = points
      .flatMap(([x1, y1], i) => {
        const [x2, y2] = points[(i + 1) % points.length] ?? [x1, y1];
        return y1 <= middle !== y2 <= middle ? [x1 + ((middle - y1) / (y2 - y1)) * (x2 - x1)] : [];
      })
      .sort((a, b) => a - b)
      .map((x) => Math.round(x));
    for (let i = 0; i + 1 < edges.length; i += 2) {
      const from = edges[i] ?? 0;
      const end = edges[i + 1] ?? 0;
      // Twigs thinner than a pixel stay visible.
      const to = part.kind === "branch" ? Math.max(end, from + 1) : end;
      for (let x = Math.max(0, from); x < Math.min(COLUMNS, to); x++) {
        const depth = (depths.get(x) ?? -1) + 1;
        depths.set(x, depth);
        pixels[y * COLUMNS + x] = pixelColor(part, x, y, depth);
      }
    }
  }
}

function pixelColor({ kind, color, tone: t, axis }: Part, x: number, y: number, depth: number): string {
  const base = tone(color, t);
  const light = (share: number) => mix(base, tone(color, "light"), share);
  const low = (share: number) => mix(base, tone(color, "low"), share);
  const limit = threshold(x, y);
  const litSide = axis !== undefined && x * CELL < axis;
  switch (kind) {
    case "lava":
      return depth < 2 ? shade(base, 0.4) : base;
    case "branch":
      return base;
    case "tree":
      if (litSide) return low(limit < 0.4 ? 0.5 : 0.28);
      return limit < 0.2 ? low(0.2) : base;
    case "water":
      if (depth === 0) return light(0.5);
      if (y % 3 === 0 && (x + y * 11) % 29 < 6) return light(0.38);
      return depth < 4 && limit < 0.5 ? low(0.45) : base;
    default:
      if (kind === "field" && depth > 3 && (y + Math.floor(x / 9)) % 4 === 0 && x % 9 < 6) return light(0.22);
      if (kind === "mist" && y % 4 === 0 && (x + y * 17) % 47 < 24) return light(0.2);
      if (depth < 2) return low(0.6);
      if (litSide) return low(limit < 0.5 ? 0.4 : 0.26);
      if (depth < 6 && limit < (6 - depth) / 6) return low(0.35);
      return axis !== undefined && limit < 0.3 ? shade(base, -0.2) : base;
  }
}

/** Mana signs in coarse pixels. */
export function PixelSigns({ colors, motif }: SignProps) {
  const list = colorList(colors);
  const pixels = sky(list);
  addStars(pixels);
  for (const { color, x, y, size: normal } of placeSigns(list, motif)) {
    // Small signs need a few more pixels, and the drop is clearer without its highlight.
    const size = motif === "large" ? normal : 52;
    const outline = signOutline(color, size);
    const rings = (motif === "pattern" && color === "U" ? outline.slice(0, 1) : outline).map((ring) =>
      ring.map(([px, py]) => [(px + x) / CELL, (py + y) / CELL] as const),
    );
    const inside = (column: number, row: number) => {
      let odd = false;
      const [cx, cy] = [column + 0.5, row + 0.5];
      for (const ring of rings) {
        ring.forEach(([x1, y1], i) => {
          const [x2, y2] = ring[(i + 1) % ring.length] ?? [x1, y1];
          if (y1 <= cy !== y2 <= cy && cx < x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1)) odd = !odd;
        });
      }
      return odd;
    };
    const half = size / CELL / 2 + 1;
    const [cx, cy] = [x / CELL, y / CELL];
    const strength = motif === "large" ? 0.75 : 0.5;
    for (let row = Math.max(0, Math.floor(cy - half)); row < Math.min(ROWS, cy + half); row++) {
      for (let column = Math.max(0, Math.floor(cx - half)); column < Math.min(COLUMNS, cx + half); column++) {
        if (!inside(column, row)) continue;
        const down = (row - cy + half) / (2 * half);
        const rim = motif === "large" && (!inside(column + 1, row) || !inside(column, row + 1));
        const dark = down > 0.35 + threshold(column, row) * 0.7;
        const fill = rim
          ? tone(color, "mid")
          : dark
            ? mix(tone(color, "light"), tone(color, "low"), 0.6)
            : tone(color, "light");
        blend(pixels, column, row, fill, strength);
      }
    }
  }
  return (
    <svg
      className="art"
      viewBox={`0 0 ${COLUMNS} ${ROWS}`}
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
    >
      {[...runs(pixels)].map(([color, d]) => (
        <path key={color} d={d} fill={color} />
      ))}
    </svg>
  );
}
