import { useId, type ReactNode } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { H, PAPER, W, colorList, mix } from "./paint.ts";
import { deadTree, polygon, random, round, type Point } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

const INK = "var(--color-map-ink)";

/** An old map seen from above: a region per colour with its own signs. */
export function OldMap({ colors }: { colors: string }) {
  const id = useId();
  const list = colorList(colors);
  const share = W / list.length;
  const seaAt = list.indexOf("U");
  const sea = seaAt < 0 ? null : { x: (seaAt + 0.5) * share, radius: share * (list.length > 1 ? 0.51 : 0.49) };
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <filter id={`${id}blur`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="26" />
      </filter>
      <rect width={W} height={H} fill="var(--color-map-ground)" />
      <g opacity="0.78" filter={`url(#${id}blur)`}>
        {list.map((color, i) => {
          const left = i === 0 ? -120 : i * share;
          const right = i === list.length - 1 ? W + 120 : (i + 1) * share;
          return (
            <rect
              key={color}
              x={left}
              y="-120"
              width={right - left}
              height={H + 240}
              fill={`var(--color-map-${color.toLowerCase()})`}
            />
          );
        })}
      </g>
      <Stains />
      <g stroke={INK} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {sea && <Sea id={id} x={sea.x} radius={sea.radius} islands={list.length === 1} small={list.length > 3} />}
        {signs(list, sea).map(({ color, x, y, size }) => (
          <g key={`${x} ${y}`} data-sign={color} transform={`translate(${x} ${y}) scale(${size})`}>
            {SIGNS[color](x + y)}
          </g>
        ))}
        <Compass />
      </g>
      <g fill="none" stroke="var(--color-map-route)" strokeLinecap="round">
        <path d="M60 236Q220 130 400 190T720 150T980 220" strokeWidth="3.4" strokeDasharray="10 9" />
        <path d="M970 210l20 20m0-20l-20 20" strokeWidth="5" />
      </g>
    </svg>
  );
}

function Stains() {
  const r = random(17);
  return Array.from({ length: 16 }, (_, i) => (
    <ellipse
      key={i}
      cx={round(r() * W)}
      cy={round(r() * H)}
      rx={round(20 + r() * 70)}
      ry={round(10 + r() * 36)}
      fill={r() > 0.5 ? PAPER : INK}
      opacity="0.09"
    />
  ));
}

/** Distance between the signs of a region, and the share of places that stay empty. */
const SPACING: Record<ManaColor, readonly [step: number, empty: number]> = {
  W: [64, 0.3],
  U: [40, 1],
  B: [42, 0.32],
  R: [70, 0.36],
  G: [36, 0.34],
  C: [80, 0.3],
};

/** Places of the signs, from top to bottom so that the lower ones stand in front. */
function signs(colors: readonly ManaColor[], sea: { x: number; radius: number } | null) {
  const r = random(17);
  const found: { color: ManaColor; x: number; y: number; size: number }[] = [];
  for (let row = 48; row < H - 8; row += 25) {
    let x = 14 + r() * 24;
    while (x < W) {
      const place = Math.floor(((x + (r() - 0.5) * 50) / W) * colors.length);
      const color = colors[Math.min(colors.length - 1, Math.max(0, place))] ?? "C";
      const [step, empty] = SPACING[color];
      const y = Math.round(row + (r() - 0.5) * 14);
      const wet = sea !== null && ((x - sea.x) / sea.radius) ** 2 + ((y - 150) / 132) ** 2 < 1.3;
      const besideCompass = x > 1010 && y < 140;
      if (r() >= empty && !wet && !besideCompass) {
        found.push({ color, x: Math.round(x), y, size: round(0.85 + r() * 0.4) });
      }
      x += step * (0.75 + r() * 0.6);
    }
  }
  return found.sort((a, b) => a.y - b.y);
}

/** One sign per colour, its foot at 0,0. `pick` differs from place to place and chooses between two forms. */
const SIGNS: Record<ManaColor, (pick: number) => ReactNode> = {
  W: (pick) =>
    pick % 8 === 0 ? (
      <>
        <path d="M-13 0v-22h4v4h4v-4h4v-12l6-8l6 8v34z" fill={PAPER} />
        <path d="M4 0v-8h4v8M5-22v4" />
      </>
    ) : (
      <>
        <path d="M-24 0Q0-22 24 0" fill="var(--color-map-field)" />
        <path d="M-9-3q4-5 8-5M3-2q5-4 9-2" strokeWidth="1" opacity="0.6" />
      </>
    ),
  // The sea has its own drawing.
  U: () => null,
  B: (pick) =>
    pick % 4 === 0 ? (
      <path d={deadTree(0, 0, 15, 2.2, pick).map(polygon).join("")} fill={INK} strokeWidth="0.8" />
    ) : (
      <path d="M-9 0h18M-5 0l-3-9M0 0v-13M5 0l3-9M-4 4h12" strokeWidth="1.4" opacity="0.8" />
    ),
  R: () => (
    <>
      <path d="M-30 0L-10-27 0-44 12-24 30 0z" fill="var(--color-map-peak)" strokeWidth="1.8" />
      <path d="M0-44L12-24 30 0H6L2-22z" fill={INK} stroke="none" opacity="0.42" />
      <path d="M-6-24l-8 15M0-26l-5 18" strokeWidth="1" opacity="0.7" />
    </>
  ),
  G: (pick) => (
    <>
      <path d="M0 0v-12" strokeWidth="2.2" />
      {pick % 3 === 0 ? (
        <path d="M0-34L10-6H-10z" fill="var(--color-map-fir)" />
      ) : (
        <path d="M-11-9q-5-12 6-15q6-9 12 0q9 5 4 15q-11 4-22 0z" fill="var(--color-map-tree)" />
      )}
      <path d="M2-12l5-4" strokeWidth="1.1" opacity="0.7" />
    </>
  ),
  C: () => (
    <>
      <path d="M-9 0l2-22l8-3l4 25z" fill="var(--color-map-stone)" />
      <path d="M-16 2h34" opacity="0.6" />
    </>
  ),
};

function Sea({
  id,
  x,
  radius,
  islands,
  small,
}: {
  id: string;
  x: number;
  radius: number;
  islands: boolean;
  small: boolean;
}) {
  const coast = polygon(
    Array.from({ length: 72 }, (_, i): Point => {
      const angle = (i / 72) * 2 * Math.PI;
      const k = 1 + 0.07 * Math.sin(angle * 5 + 1) + 0.06 * Math.sin(angle * 8) + 0.035 * Math.sin(angle * 17);
      return [x + Math.cos(angle) * radius * k, 150 + Math.sin(angle) * 130 * k];
    }),
  );
  const r = random(23);
  const waves = Array.from({ length: Math.round(radius / 8) + 12 }, () => {
    const angle = r() * 2 * Math.PI;
    const out = Math.sqrt(r()) * 0.82;
    const left = round(x + Math.cos(angle) * radius * out - 9);
    return `M${left} ${round(150 + Math.sin(angle) * 105 * out)}q4.5-6 9 0q4.5-6 9 0`;
  }).join("");
  return (
    <g data-sign="U">
      <clipPath id={`${id}coast`}>
        <path d={coast} />
      </clipPath>
      <path d={coast} fill="var(--color-map-sea)" strokeWidth="2.6" />
      <g clipPath={`url(#${id}coast)`}>
        <path d={coast} strokeWidth="34" opacity="0.16" />
        <path d={coast} strokeWidth="22" opacity="0.16" />
        <path d={coast} strokeWidth="11" opacity="0.2" />
      </g>
      <path d={waves} strokeWidth="1.3" opacity="0.6" />
      {islands && (
        <>
          <Island x={330} y={120} />
          <Island x={820} y={200} />
        </>
      )}
      <g transform={`translate(${islands ? x + 120 : x} 160) scale(${small ? 0.8 : 1.15})`} strokeWidth="1.7">
        <path d="M-30 8q30 12 62 0l8-12q-38 12-76 2z" fill="var(--color-art-wood)" />
        <path d="M0 8V-46M0-44q26 12 20 34q-10 4-20 2zM-4-38q-20 14-18 28q8 4 18 0z" fill={PAPER} />
      </g>
    </g>
  );
}

function Island({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-60 0q10-30 44-26q30-14 56 8q36 2 26 24q-30 22-66 14q-44 10-60-20z"
        fill="var(--color-map-field)"
        strokeWidth="2.2"
      />
      <path d="M-20 4l14-24 14 24M6-8l10-14 14 24" fill="var(--color-map-peak)" strokeWidth="1.8" />
    </g>
  );
}

function Compass() {
  const point = (angle: number, length: number): Point => [Math.cos(angle) * length, Math.sin(angle) * length];
  return (
    <g transform="translate(1085 78)" strokeWidth="0.8">
      <circle r="40" strokeWidth="1.4" />
      <circle r="36" />
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i * Math.PI) / 8;
        const tip = point(angle, i % 4 === 0 ? 52 : i % 2 === 0 ? 36 : 24);
        return (
          <g key={i}>
            <path d={polygon([[0, 0], point(angle - 0.2, 11), tip])} fill={INK} stroke="none" />
            <path d={polygon([[0, 0], point(angle + 0.2, 11), tip])} fill={PAPER} />
          </g>
        );
      })}
    </g>
  );
}

/** Mana signs drawn in ink and hatched like the mountains of a map. */
export function MapSigns({ colors, motif }: SignProps) {
  const id = useId();
  const list = colorList(colors);
  const share = W / list.length;
  const large = motif === "large";
  return (
    <SignPicture>
      <rect width={W} height={H} fill="var(--color-map-ground)" />
      <linearGradient id={`${id}ground`}>
        {list.map((color, i) => (
          <stop key={color} offset={((i + 0.5) * share) / W} stopColor={`var(--color-map-${color.toLowerCase()})`} />
        ))}
      </linearGradient>
      <rect width={W} height={H} fill={`url(#${id}ground)`} opacity="0.7" />
      <Stains />
      <path
        d="M0 75H1200M0 150H1200M0 225H1200M200 0V300M400 0V300M600 0V300M800 0V300M1000 0V300"
        stroke={INK}
        strokeWidth="0.8"
        opacity="0.22"
      />
      <g opacity={large ? 0.9 : 0.62}>
        <PlacedSigns
          id={id}
          signs={placeSigns(list, motif)}
          draw={({ color, size }) => {
            const d = signPath(color, size);
            const gap = large ? 6 : 4;
            const hatch = Array.from(
              { length: Math.ceil(size / gap) },
              (_, i) => `M${-size / 2} ${round(i * gap - size / 2)}h${size}`,
            );
            return (
              <g fillRule="evenodd" stroke={INK} strokeLinejoin="round">
                <clipPath id={`${id}${color}`}>
                  <path d={d} clipRule="evenodd" />
                </clipPath>
                {large && <path d={d} fill="none" strokeWidth="22" opacity="0.1" />}
                {large && <path d={d} fill="none" strokeWidth="12" opacity="0.14" />}
                <path
                  d={d}
                  fill={mix(`var(--color-map-${color.toLowerCase()})`, PAPER, 0.4)}
                  strokeWidth={large ? 2.6 : 1.5}
                />
                <g clipPath={`url(#${id}${color})`}>
                  <path d={hatch.join("")} strokeWidth="0.9" opacity="0.4" />
                  {large && <path d={d} fill="none" strokeWidth="14" opacity="0.14" />}
                </g>
              </g>
            );
          }}
        />
      </g>
    </SignPicture>
  );
}
