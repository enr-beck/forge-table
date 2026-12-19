import { useId } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { H, W, PAPER, WHITE, colorList, mix, skyAt, tone } from "./paint.ts";
import { ground, landscape, polygon, random, type Part, type Point, type Scene } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

/** The landscape cut out of paper: sheets lie on top of each other, each casts a soft shadow on those below. */
export function PaperCut({ colors }: { colors: string }) {
  const id = useId();
  const list = colorList(colors);
  const { parts, sun } = landscape(list);
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <Sky id={id} colors={list} sun={sun} />
      {[[sun.x - 152, 40, 0.75] as const, ...CLOUDS].map(([x, y, scale]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <Sheet d={CLOUD} fill={mix(skyAt(list, x + 60, 0.8), PAPER, 0.4)} />
        </g>
      ))}
      {sheets(parts).map((sheet, i) => (
        <Sheet key={i} {...sheet} />
      ))}
    </svg>
  );
}

const CLOUD = "M0 30a14 14 0 0 1 4-27a24 24 0 0 1 42-10a19 19 0 0 1 33 8a15 15 0 0 1 26 7a11 11 0 0 1 3 22z";
/** x, y, size; a third one lies beside the sun. */
const CLOUDS = [
  [840, 34, 1],
  [985, 88, 0.6],
] as const;

/** Soft without a filter, which would be slow on this area: wide, faint strokes on top of each other. */
const SHADOW = [
  [20, 0.07],
  [14, 0.1],
  [8, 0.14],
  [3.5, 0.2],
] as const;

function Sheet({ d, fill }: { d: string; fill: string }) {
  return (
    <g strokeLinejoin="round">
      {SHADOW.map(([width, opacity]) => (
        <path
          key={width}
          d={d}
          fill="none"
          stroke="var(--color-art-black)"
          strokeWidth={width}
          opacity={opacity}
          transform="translate(0 4)"
        />
      ))}
      <path d={d} fill={fill} />
      {/* The bright edge of the paper, only outside: inside, pieces of the same sheet overlap. */}
      <path d={d} fill={fill} stroke={WHITE} strokeOpacity="0.28" strokeWidth="1.6" />
      <path d={d} fill={fill} />
    </g>
  );
}

/** Sheets with a hole around the sun, the outermost on top: the sky gets darker step by step. */
function Sky({ id, colors, sun }: { id: string; colors: readonly ManaColor[]; sun: Scene["sun"] }) {
  const radii = [105, 190, 310, 470, 680];
  const light = tone(sun.color, "light");
  const paper = (step: number) => (
    <linearGradient id={`${id}${step}`} gradientUnits="userSpaceOnUse" x1="0" x2={W}>
      {[0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map((x) => (
        <stop
          key={x}
          offset={x}
          stopColor={mix(skyAt(colors, x * W, 1 - step / radii.length), light, Math.max(0, 0.34 - step * 0.12))}
        />
      ))}
    </linearGradient>
  );
  return (
    <>
      {paper(0)}
      <rect width={W} height={H} fill={`url(#${id}0)`} />
      {sun.radius > 0 && <Sheet d={polygon(around(sun, sun.radius, 1))} fill={light} />}
      {radii.map((radius, i) => (
        <g key={radius}>
          {paper(i + 1)}
          <Sheet
            d={`M-30-30V${H + 30}H${W + 30}V-30z${polygon(around(sun, radius, 0.62, i + 1))}`}
            fill={`url(#${id}${i + 1})`}
          />
        </g>
      ))}
    </>
  );
}

/** A ring around the sun, clockwise; `flat` below 1 makes it wider than high, a seed makes it wavy. */
function around(sun: Scene["sun"], radius: number, flat: number, seed?: number): Point[] {
  const r = random(seed ?? 0);
  const [a, b] = [r() * 6, r() * 6];
  const wavy = seed === undefined ? 0 : 1;
  return Array.from({ length: 90 }, (_, i): Point => {
    const angle = (i / 90) * 2 * Math.PI;
    const k = radius * (1 + wavy * (0.06 * Math.sin(angle * 5 + a) + 0.035 * Math.sin(angle * 9 + b)));
    return [sun.x + Math.cos(angle) * k, sun.y + Math.sin(angle) * k * flat];
  });
}

/** The sea of the landscape is only two plain areas; here it is cut into rows of waves. */
const WAVES = [216, 234, 254, 277].map((y, row) => ({
  d: polygon(ground((x) => y - (6 + row * 1.5) * Math.abs(Math.sin((x + row * 37) / (30 + row * 7))), -20, W + 20)),
  fill: mix(tone("U", "low"), tone("U", "near"), 0.15 + row * 0.24),
}));

/** Neighbouring parts of one colour and depth are cut from one sheet, a tree together with its trunk. */
function sheets(parts: readonly Part[]): { d: string; fill: string }[] {
  const found: { part: Part; d: string; fill: string }[] = [];
  for (const part of parts) {
    if (part.kind === "water") {
      if (part.tone === "mid") found.push(...WAVES.map((sheet) => ({ part, ...sheet })));
      continue;
    }
    const last = found.at(-1);
    const d = polygon(clockwise(cut(part)));
    if (last && last.part.color === part.color && (last.part.tone === part.tone || part.kind === "trunk")) {
      last.d += d;
    } else {
      const paper = tone(part.color, part.tone);
      const fill =
        part.kind === "lava" ? paper : mix(paper, tone(part.color, "low"), part.tone === "near" ? 0.15 : 0.3);
      found.push({ part, d, fill });
    }
  }
  return found;
}

/** Trees stand a little deeper, so that no gap shows below them; a bank that starts inside the picture slopes down. */
function cut({ kind, points }: Part): readonly Point[] {
  if (kind === "tree" || kind === "trunk") return points.map(([x, y]): Point => [x, y + 16]);
  const [x, y] = points.at(-1) ?? [0, 0];
  return kind === "ground" && x > 0 ? [...points.slice(0, -1), [x - 110, y]] : points;
}

/** All in the same direction, otherwise overlapping pieces of one path would cancel each other out. */
function clockwise(points: readonly Point[]): readonly Point[] {
  const area = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length] ?? [x, y];
    return sum + x * nextY - nextX * y;
  }, 0);
  return area < 0 ? [...points].reverse() : points;
}

/** Mana signs cut out of paper; the large ones lie on a second, darker sheet. */
export function PaperCutSigns({ colors, motif }: SignProps) {
  const id = useId();
  const list = colorList(colors);
  const large = motif === "large";
  const center = list[Math.floor(list.length / 2)] ?? "C";
  return (
    <SignPicture>
      <Sky id={id} colors={list} sun={{ x: 600, y: 150, radius: 0, color: center }} />
      <g opacity={large ? 0.95 : 0.8}>
        <PlacedSigns
          id={id}
          signs={placeSigns(list, motif)}
          draw={({ color, size }) => {
            const d = signPath(color, size);
            return large ? (
              <g fillRule="evenodd" strokeLinejoin="round">
                <path
                  d={d}
                  fill="none"
                  stroke="var(--color-art-black)"
                  strokeWidth="32"
                  opacity="0.1"
                  transform="translate(0 5)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="var(--color-art-black)"
                  strokeWidth="24"
                  opacity="0.2"
                  transform="translate(0 4)"
                />
                <path d={d} fill={tone(color, "mid")} stroke={tone(color, "mid")} strokeWidth="18" />
                <Sheet d={d} fill={mix(tone(color, "low"), tone(color, "light"), 0.45)} />
              </g>
            ) : (
              <g fillRule="evenodd" strokeLinejoin="round">
                <path
                  d={d}
                  fill="none"
                  stroke="var(--color-art-black)"
                  strokeWidth="6"
                  opacity="0.14"
                  transform="translate(0 2)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="var(--color-art-black)"
                  strokeWidth="3"
                  opacity="0.2"
                  transform="translate(0 2)"
                />
                <path
                  d={d}
                  fill={mix(tone(color, "low"), tone(color, "light"), 0.35)}
                  stroke={WHITE}
                  strokeOpacity="0.2"
                  strokeWidth="0.7"
                />
              </g>
            );
          }}
        />
      </g>
    </SignPicture>
  );
}
