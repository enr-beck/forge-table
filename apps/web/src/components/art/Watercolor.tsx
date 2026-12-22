import type { ReactNode } from "react";
import { H, W, PAPER, colorList, mix, shade, skyAt, tone } from "./paint.ts";
import { bankSlope, landscape, polygon, random, type Part, type Point } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signOutline, type SignProps } from "./signs.ts";

/** The landscape in watercolour: thin washes with uneven edges on paper, darker where the paint dried. */
export function Watercolor({ colors }: { colors: string }) {
  const list = colorList(colors);
  const { parts, sun } = landscape(list);
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <Sky colors={colors} />
      {sun.radius > 0 && (
        <g>
          {[2.6, 1.8, 1].map((size, i) => (
            <path
              key={size}
              d={polygon(uneven(circle(sun.x, sun.y, sun.radius * size), 3.5, 40 + i))}
              fill={mix(tone(sun.color, "light"), PAPER, 0.4 - i * 0.2)}
              opacity={0.3 + i * 0.25}
            />
          ))}
        </g>
      )}
      {parts.map((part, i) => (
        <Wash key={i} points={bankSlope(part)} fill={paint(part)} by={SMALL.has(part.kind) ? 2 : 6} seed={i + 1} />
      ))}
    </svg>
  );
}

const SMALL: ReadonlySet<Part["kind"]> = new Set(["tree", "trunk", "branch", "lava"]);

const paint = ({ color, tone: t }: Part) => mix(tone(color, t), PAPER, t === "far" ? 0.38 : t === "mid" ? 0.2 : 0.06);

const circle = (x: number, y: number, r: number): Point[] =>
  Array.from({ length: 60 }, (_, i): Point => {
    const a = (i / 60) * 2 * Math.PI;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

/** The outline with more points, each moved a little. */
function uneven(points: readonly Point[], by: number, seed: number): Point[] {
  const r = random(seed);
  return points.flatMap(([x, y], i) => {
    const [toX, toY] = points[(i + 1) % points.length] ?? [x, y];
    const steps = Math.max(1, Math.min(60, Math.round(Math.hypot(toX - x, toY - y) / 18)));
    return Array.from({ length: steps }, (_, s): Point => {
      const at = s / steps;
      return [x + (toX - x) * at + (r() - 0.5) * by, y + (toY - y) * at + (r() - 0.5) * by];
    });
  });
}

/** Three thin layers with different edges; where they overlap the colour is strongest, and the last one dries dark. */
function Wash({ points, fill, by, seed }: { points: readonly Point[]; fill: string; by: number; seed: number }) {
  return (
    <g fill={fill} strokeLinejoin="round">
      <path d={polygon(uneven(points, by * 2.2, seed * 3))} opacity="0.35" />
      <path d={polygon(uneven(points, by * 1.3, seed * 3 + 1))} opacity="0.55" />
      <path
        d={polygon(uneven(points, by, seed * 3 + 2))}
        fillOpacity="0.6"
        stroke={shade(fill, -0.35)}
        strokeWidth="1.1"
        strokeOpacity="0.5"
      />
    </g>
  );
}

/** Wet paint that ran together: large pale spots in the sky's colours. */
function Sky({ colors, children }: { colors: string; children?: ReactNode }) {
  const list = colorList(colors);
  const r = random(11);
  const spots = Array.from({ length: 46 }, (_, i) => {
    const x = r() * W;
    const y = r() * H;
    const size = 55 + r() * 95;
    const points = circle(x, y, size).map(([px, py]): Point => [x + (px - x) * 1.7, py]);
    return { d: polygon(uneven(points, 9, 100 + i)), fill: mix(skyAt(list, x, y / H), PAPER, 0.12 + r() * 0.35) };
  });
  return (
    <>
      <rect width={W} height={H} fill={mix(PAPER, skyAt(list, W / 2, 0.8), 0.45)} />
      {spots.map((spot, i) => (
        <path key={i} {...spot} opacity="0.42" />
      ))}
      {children}
    </>
  );
}

/** Mana signs painted with a full brush. */
export function WatercolorSigns({ colors, motif }: SignProps) {
  const large = motif === "large";
  return (
    <SignPicture>
      <Sky colors={colors} />
      <PlacedSigns
        id={`watercolor${motif}${colors}`}
        signs={placeSigns(colorList(colors), motif)}
        draw={({ color, size }) => {
          const fill = large ? tone(color, "mid") : mix(tone(color, "mid"), PAPER, 0.1);
          const layer = (by: number, seed: number) =>
            signOutline(color, size)
              .map((ring) => polygon(large ? uneven(ring, by, seed) : ring))
              .join("");
          return (
            <g fill={fill} fillRule="evenodd" strokeLinejoin="round">
              {large && <path d={layer(9, 1)} opacity="0.3" />}
              {large && <path d={layer(5, 2)} opacity="0.45" />}
              <path
                d={layer(3, 3)}
                fillOpacity="0.62"
                stroke={shade(fill, -0.4)}
                strokeWidth={large ? 1.6 : 0.8}
                strokeOpacity="0.6"
              />
            </g>
          );
        }}
      />
    </SignPicture>
  );
}
