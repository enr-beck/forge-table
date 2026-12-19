import { useId, type ReactNode } from "react";
import { H, INK, W, WHITE, colorList, mix, shade, skyAt, tone } from "./paint.ts";
import { landscape, polygon, random, type Part, type Point, type Scene } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

/** The landscape as a church window: panes of coloured glass between dark strips of lead. */
export function StainedGlass({ colors }: { colors: string }) {
  const id = useId();
  const list = colorList(colors);
  const { parts, sun } = landscape(list);
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <defs>
        <radialGradient id={`${id}glow`} gradientUnits="userSpaceOnUse" cx={sun.x} cy={sun.y} r="520">
          <stop offset="0" stopColor={WHITE} stopOpacity="0.28" />
          <stop offset="1" stopColor={WHITE} stopOpacity="0" />
        </radialGradient>
        {parts.map(
          (part, i) =>
            part.pane !== undefined && (
              <clipPath key={i} id={`${id}${i}`}>
                <path d={polygon(part.points)} />
              </clipPath>
            ),
        )}
      </defs>
      <g stroke={INK} strokeWidth="2.5">
        {panes(0, 0, W, 230, 104, 11).map(({ center: [x, y], points, chance }, i) => {
          const sky = skyAt(list, x, Math.min(1, Math.max(0, y / 210)));
          return <path key={i} d={polygon(points)} fill={shade(sky, (chance - 0.4) * 0.4)} />;
        })}
        {rays(sun, skyAt(list, sun.x, 0.5)).map((ray, i) => (
          <path key={i} d={ray.d} fill={ray.fill} />
        ))}
        <circle cx={sun.x} cy={sun.y} r={sun.radius} fill={tone(sun.color, "light")} strokeWidth="3.5" />
        {parts.map((part, i) => (
          <g key={i}>{drawPart(part, i, `${id}${i}`)}</g>
        ))}
      </g>
      <rect width={W} height={H} fill={`url(#${id}glow)`} />
    </svg>
  );
}

/** Two rings of panes around the sun. */
function rays(sun: Scene["sun"], sky: string) {
  return [
    { radius: sun.radius * 2.7, count: 16, turn: 0, share: 0.25 },
    { radius: sun.radius * 1.75, count: 12, turn: 0.5, share: 0.55 },
  ].flatMap(({ radius, count, turn, share }) =>
    Array.from({ length: count }, (_, i) => {
      const at = (n: number): Point => {
        const angle = ((n + turn) * 2 * Math.PI) / count;
        return [sun.x + Math.cos(angle) * radius, sun.y + Math.sin(angle) * radius];
      };
      return {
        d: polygon([[sun.x, sun.y], at(i), at(i + 1)]),
        fill: mix(sky, tone(sun.color, "light"), share + (i % 2) * 0.16),
      };
    }),
  );
}

function drawPart(part: Part, index: number, clipId: string): ReactNode {
  const { points, axis, kind, pane } = part;
  const d = polygon(points);
  const color = tone(part.color, part.tone);
  if (pane !== undefined) {
    const xs = points.map(([x]) => x);
    const left = Math.max(0, Math.min(...xs));
    const right = Math.min(W, Math.max(...xs));
    const top = Math.min(...points.map(([, y]) => y));
    const glass = mix(color, tone(part.color, "low"), 0.22);
    return (
      <>
        <g clipPath={`url(#${clipId})`}>
          {panes(left, top, right, H, pane, index * 7 + 3).map((p, i) => {
            const side = axis === undefined ? 0 : p.center[0] < axis ? 0.14 : -0.16;
            const glint = kind === "water" && p.chance > 0.82;
            const fill = glint
              ? mix(color, tone(part.color, "light"), 0.45)
              : shade(glass, (p.chance - 0.35) * 0.45 + side);
            return <path key={i} d={polygon(p.points)} fill={fill} />;
          })}
        </g>
        <path d={d} fill="none" strokeWidth="4.5" />
      </>
    );
  }
  if (axis !== undefined) {
    const fir = mix(color, tone(part.color, "low"), 0.3);
    return (
      <>
        <path d={d} fill={fir} />
        <path d={polygon(points.filter(([x]) => x <= axis))} fill={shade(fir, 0.16)} stroke="none" />
        <path d={d} fill="none" strokeLinejoin="round" />
      </>
    );
  }
  return kind === "branch" ? <path d={d} fill={INK} strokeWidth="1.5" /> : <path d={d} fill={color} strokeWidth="3" />;
}

interface Pane {
  readonly center: Point;
  readonly points: readonly Point[];
  /** 0 to 1, for the brightness. */
  readonly chance: number;
}

/** Covers a rectangle with irregular panes: each is the area nearest to its centre (a Voronoi diagram). */
function panes(left: number, top: number, right: number, bottom: number, size: number, seed: number): Pane[] {
  const r = random(seed);
  const columns = Math.ceil((right - left) / size) + 3;
  const rows = Math.ceil((bottom - top) / (size * 0.8)) + 3;
  const centers = Array.from({ length: rows }, (_, row) =>
    Array.from(
      { length: columns },
      (_, column): Point => [
        left + (column - 0.5 + (row % 2) * 0.5 + (r() - 0.5) * 0.7) * size,
        top + (row - 0.5 + (r() - 0.5) * 0.7) * size * 0.8,
      ],
    ),
  );
  return centers.flatMap((line, row) =>
    line.map((center, column) => {
      const [x, y] = center;
      const s = 2 * size;
      let points: Point[] = [
        [x - s, y - s],
        [x + s, y - s],
        [x + s, y + s],
        [x - s, y + s],
      ];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const other = dx === 0 && dy === 0 ? undefined : centers[row + dy]?.[column + dx];
          if (other) points = nearerTo(center, other, points);
        }
      }
      return { center, points, chance: r() };
    }),
  );
}

/** The part of a polygon that is nearer to a than to b. */
function nearerTo(a: Point, b: Point, points: readonly Point[]): Point[] {
  const distance = ([x, y]: Point) => (x - (a[0] + b[0]) / 2) * (b[0] - a[0]) + (y - (a[1] + b[1]) / 2) * (b[1] - a[1]);
  return points.flatMap((p, i) => {
    const next = points[(i + 1) % points.length] ?? p;
    const d = distance(p);
    const dNext = distance(next);
    const kept: Point[] = d <= 0 ? [p] : [];
    if (d <= 0 !== dNext <= 0) {
      const t = d / (d - dNext);
      kept.push([p[0] + (next[0] - p[0]) * t, p[1] + (next[1] - p[1]) * t]);
    }
    return kept;
  });
}

/** Mana signs of bright glass in a window of plain panes. */
export function GlassSigns({ colors, motif }: SignProps) {
  const id = useId();
  const list = colorList(colors);
  const large = motif === "large";
  return (
    <SignPicture>
      <g stroke={INK} strokeWidth="2.5">
        {panes(0, 0, W, H, 104, 11).map(({ center: [x, y], points, chance }, i) => (
          <path
            key={i}
            d={polygon(points)}
            fill={shade(skyAt(list, x, Math.min(1, Math.max(0, y / 300))), (chance - 0.4) * 0.4)}
          />
        ))}
        <g opacity={large ? 0.92 : 0.7}>
          <PlacedSigns
            id={id}
            signs={placeSigns(list, motif)}
            draw={({ color, size }) => {
              const d = signPath(color, size);
              const glass = mix(tone(color, "light"), tone(color, "low"), 0.4);
              return (
                <g strokeLinejoin="round">
                  <clipPath id={`${id}${color}`}>
                    <path d={d} clipRule="evenodd" />
                  </clipPath>
                  <g clipPath={`url(#${id}${color})`} strokeWidth={large ? 2.5 : 1.4}>
                    {panes(-size / 2, -size / 2, size / 2, size / 2, size * (large ? 0.3 : 0.75), 5).map(
                      ({ points, chance }, i) => (
                        <path key={i} d={polygon(points)} fill={shade(glass, (chance - 0.4) * 0.6)} />
                      ),
                    )}
                  </g>
                  <path d={d} fill="none" strokeWidth={large ? 5 : 2.4} />
                </g>
              );
            }}
          />
        </g>
      </g>
    </SignPicture>
  );
}
