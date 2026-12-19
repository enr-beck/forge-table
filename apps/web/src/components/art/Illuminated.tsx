import { useId, type ReactNode } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { colorSlots } from "../../game/backgrounds.ts";
import { H, PAPER, W, colorList, mix, tone } from "./paint.ts";
import { polygon, random, round, type Point } from "./shapes.ts";
import { PlacedSigns } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

const INK = "var(--color-book-ink)";
const GOLD = "var(--color-book-gold)";
const GOLD_LIGHT = "var(--color-book-gold-light)";
const GOLD_DARK = "var(--color-book-gold-dark)";

/**
 * A page of a medieval book: a frame of vines and gold with a medallion per colour, the middle almost empty.
 * Unlike the other drawings it is never cut off at the sides: the left and the right part keep to their edge
 * and meet in the middle, whatever the shape of the half.
 */
export function Illuminated({ colors, children }: { colors: string; children?: ReactNode }) {
  const id = useId();
  const list = colorList(colors);
  const gold = `url(#${id}gold)`;
  const last = list.length - 1;
  // Enough for a half that is more than five times as wide as high.
  const cells = Math.ceil(22 / list.length) + 1;
  return (
    <svg className="art">
      <linearGradient id={`${id}gold`} x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0" stopColor={GOLD_LIGHT} />
        <stop offset="0.45" stopColor={GOLD} />
        <stop offset="1" stopColor={GOLD_DARK} />
      </linearGradient>
      <radialGradient id={`${id}page`} r="0.75">
        <stop offset="0.3" stopColor="var(--color-book-page)" />
        <stop offset="1" stopColor="var(--color-book-edge)" />
      </radialGradient>
      <linearGradient id={`${id}wash`}>
        {colorSlots(colors).map(({ color, center }) => (
          <stop key={color} offset={center / 100} stopColor={tone(color, "low")} />
        ))}
      </linearGradient>
      <rect width="100%" height="100%" fill={`url(#${id}page)`} />
      <rect width="100%" height="100%" fill={`url(#${id}wash)`} opacity="0.22" />
      {children}
      {colorSlots(colors).map(({ color, left, center }, i) => (
        <g key={color} data-band={color}>
          <Band color={color} from={left} to={center} count={cells} start={i === 0 ? INNER : 0} />
          <Band color={color} from={center} to={2 * center - left} count={cells} start={i === last ? INNER : 0} right />
        </g>
      ))}
      <Side color={list[0] ?? "C"} gold={gold} />
      <Side color={list[last] ?? "C"} gold={gold} right />
      {colorSlots(colors).map(({ color, center }) => (
        <svg key={color} x={`${center - 50}%`} width="100%" height="100%" viewBox="-150 0 300 300" overflow="visible">
          <Medallion color={color} y={27} gold={gold} />
          <Medallion color={color} y={273} gold={gold} />
        </svg>
      ))}
    </svg>
  );
}

/** Outer edge and width of the frame, length of one piece of it. */
const EDGE = 9;
const BAND = 30;
const INNER = EDGE + BAND;
const CELL = 37;

/**
 * Half of a colour's share of the upper and lower frame, in percent of the width, so that every colour gets
 * the same length on every screen. It starts at the outer end; what is too long is cut off below the medallion.
 */
function Band({
  color,
  from,
  to,
  count,
  start,
  right = false,
}: {
  color: ManaColor;
  from: number;
  to: number;
  count: number;
  start: number;
  right?: boolean;
}) {
  return (
    <svg
      x={`${from}%`}
      width={`${to - from}%`}
      height="100%"
      viewBox="0 0 1 300"
      preserveAspectRatio={right ? "xMaxYMid" : "xMinYMid"}
    >
      <g transform={right ? "translate(1 0) scale(-1 1)" : undefined}>
        {[EDGE + BAND / 2, 300 - EDGE - BAND / 2].map((y) => (
          <g key={y}>
            {Array.from({ length: count }, (_, i) => (
              <Vine key={i} x={start + (i + 0.5) * CELL} y={y} color={color} odd={i % 2 === 1} />
            ))}
            {start === 0 && <rect y={y - BAND / 2} width="1.5" height={BAND} fill={GOLD} />}
          </g>
        ))}
      </g>
    </svg>
  );
}

/** The left or right edge with its corners, and the gold lines up to the middle of the page. */
function Side({ color, gold, right = false }: { color: ManaColor; gold: string; right?: boolean }) {
  const line = (at: number) => `M1200 ${at}H${at}V${300 - at}H1200`;
  return (
    <svg
      x={right ? "50%" : "0"}
      width="50%"
      height="100%"
      viewBox="0 0 300 300"
      preserveAspectRatio={right ? "xMaxYMid" : "xMinYMid"}
    >
      <g transform={right ? "translate(300 0) scale(-1 1)" : undefined}>
        {Array.from({ length: 6 }, (_, i) => (
          <Vine key={i} x={EDGE + BAND / 2} y={INNER + (i + 0.5) * CELL} color={color} odd={i % 2 === 1} upright />
        ))}
        <g fill="none">
          <path d={line(EDGE)} stroke={GOLD_DARK} strokeWidth="5" />
          <path d={line(EDGE)} stroke={GOLD} strokeWidth="3" />
          <path d={line(INNER)} stroke={GOLD_DARK} strokeWidth="4" />
          <path d={line(INNER)} stroke={GOLD_LIGHT} strokeWidth="1.8" />
        </g>
        <Corner y={EDGE + BAND / 2} gold={gold} color={color} />
        <Corner y={300 - EDGE - BAND / 2} gold={gold} color={color} />
        <Twigs color={color} gold={gold} />
        <g transform="translate(0 300) scale(1 -1)">
          <Twigs color={color} gold={gold} />
        </g>
      </g>
    </svg>
  );
}

/** A piece of the frame: the stem runs through, a tendril curls around a flower of the colour. */
function Vine({
  x,
  y,
  color,
  odd,
  upright = false,
}: {
  x: number;
  y: number;
  color: ManaColor;
  odd: boolean;
  upright?: boolean;
}) {
  const half = CELL / 2;
  return (
    <g transform={`translate(${x} ${y})${upright ? " rotate(90)" : ""}${odd ? " scale(1 -1)" : ""}`}>
      <rect
        x={-half - 0.3}
        y={-BAND / 2}
        width={CELL + 0.6}
        height={BAND}
        fill={mix(tone(color, "near"), tone(color, "mid"), odd ? 0.7 : 0.15)}
      />
      <path
        d={`M${-half} 0C-13 13 8 16 12 5C16-8 2-14-6-9C-12-4-9 5-2 5M12 5C14 1 16 0 ${half} 0M-12 7q-4 2-4 5M12-3q4-4 3-8`}
        fill="none"
        stroke={GOLD}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path d="M-14 12q-5-3-4-8q5 1 4 8zM13-8q-1-5 5-5q1 5-5 5zM13 8q4 0 5 5q-6 1-5-5z" fill={tone(color, "low")} />
      <g transform={upright ? "translate(2 -2) rotate(-90)" : "translate(2 -2)"}>{FLOWERS[color]}</g>
    </g>
  );
}

const petals = (count: number, d: string, fill: string) =>
  Array.from({ length: count }, (_, i) => (
    <path key={i} d={d} fill={fill} transform={`rotate(${(i * 360) / count})`} />
  ));

/** What grows in the vines of each colour, about 14 units wide. */
const FLOWERS: Record<ManaColor, ReactNode> = {
  // Daisy
  W: (
    <>
      {petals(8, "M0 0Q-2.6-4 0-7Q2.6-4 0 0z", PAPER)}
      <circle r="2" fill={GOLD} />
    </>
  ),
  // Bellflower
  U: petals(5, "M0 1Q-4-3 0-7.5Q4-3 0 1z", tone("U", "light")),
  // Berries
  B: (
    <g fill={tone("B", "light")}>
      <circle cx="-3" cy="-1" r="3" />
      <circle cx="3" cy="-2" r="3" />
      <circle cx="0" cy="3.4" r="3" />
    </g>
  ),
  // Tulip like a flame
  R: <path d="M0 6C-7 4-6-3-5-7Q-2-5-2-3Q-1-7 1-9Q2-5 3-3Q4-5 6-6C7 0 6 5 0 6z" fill={tone("R", "light")} />,
  // Clover
  G: petals(3, "M0 1C-6-2-4-8 0-6C4-8 6-2 0 1z", tone("G", "light")),
  // Seed pod
  C: (
    <>
      <circle r="5.4" fill={tone("C", "light")} />
      <circle r="2.4" fill={tone("C", "near")} />
    </>
  ),
};

function Corner({ y, gold, color }: { y: number; gold: string; color: ManaColor }) {
  return (
    <g transform={`translate(${EDGE + BAND / 2} ${y})`}>
      <rect x="-18" y="-18" width="36" height="36" fill={gold} stroke={INK} strokeWidth="1" />
      <path
        d="M-6-6a6 6 0 0 1 12 0a6 6 0 0 1 0 12a6 6 0 0 1-12 0a6 6 0 0 1 0-12z"
        fill={tone(color, "mid")}
        stroke={INK}
      />
      {FLOWERS[color]}
    </g>
  );
}

/** A thin twig from one point to another: the line, and leaves on both sides in turn. */
function twig(from: Point, to: Point, bend: number, count: number) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const at = (t: number): Point => {
    const side = (Math.sin(t * Math.PI * 2) * bend) / length;
    return [from[0] + dx * t - dy * side, from[1] + dy * t + dx * side];
  };
  const r = random(12);
  const line = Array.from({ length: 25 }, (_, i) => at(i / 24));
  const leaves = Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count;
    const [x, y] = at(t);
    const [beforeX, beforeY] = at(t - 0.02);
    const side = i === count - 1 ? 0 : i % 2 === 0 ? 62 : -62;
    const angle = round((Math.atan2(y - beforeY, x - beforeX) * 180) / Math.PI + side);
    return { x: round(x), y: round(y), angle, stalk: round(3 + r() * 4), dot: i % 3 === 1 };
  });
  return { d: `M${line.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}`, leaves };
}

const TWIGS = [
  twig([INNER, 46], [172, 62], 8, 12),
  twig([INNER + 4, INNER], [64, 128], 7, 8),
  twig([INNER + 6, INNER + 4], [112, 98], -7, 7),
];

/** Twigs with small leaves and gold dots that grow from a corner of the frame into the page. */
function Twigs({ color, gold }: { color: ManaColor; gold: string }) {
  return (
    <g stroke={INK} strokeWidth="0.5">
      <path d={TWIGS.map((t) => t.d).join("")} fill="none" strokeWidth="1" opacity="0.75" />
      {TWIGS.flatMap((t) => t.leaves).map(({ x, y, angle, stalk, dot }) => (
        <g key={`${x} ${y}`} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d={`M0 0h${stalk}`} strokeWidth="0.8" opacity="0.75" />
          {dot ? (
            <circle cx={stalk + 2} r="2.6" fill={gold} />
          ) : (
            <path d={`M${stalk} 0q3-4 8 0q-5 4-8 0z`} fill={tone(color, "far")} />
          )}
        </g>
      ))}
    </g>
  );
}

const STAR = polygon(
  Array.from({ length: 24 }, (_, i): Point => {
    const a = (i * Math.PI) / 12;
    const radius = i % 2 === 0 ? 27 : 24;
    return [Math.sin(a) * radius, Math.cos(a) * radius];
  }),
);

function Medallion({ color, y, gold }: { color: ManaColor; y: number; gold: string }) {
  return (
    <g data-sign={color} transform={`translate(0 ${y})`}>
      <path d={STAR} fill={gold} stroke={INK} strokeWidth="1" />
      <circle r="21" fill={mix(tone(color, "near"), tone(color, "top"), 0.5)} stroke={INK} strokeWidth="1.2" />
      <g stroke={INK} strokeWidth="0.9" strokeLinejoin="round">
        {MOTIFS[color](gold)}
      </g>
    </g>
  );
}

/** One picture per colour, inside a circle with the radius 19. */
const MOTIFS: Record<ManaColor, (gold: string) => ReactNode> = {
  // Sun with a face
  W: (gold) => (
    <>
      {petals(12, "M-2.6-9L0-18L2.6-9z", gold)}
      <circle r="9.5" fill={tone("W", "light")} />
      <path d="M-5-1.5q1.7-2 3.4 0M1.6-1.5q1.7-2 3.4 0M0-1v3.4h-1M-3 5q3 2 6 0" fill="none" />
    </>
  ),
  // Fish above waves
  U: (gold) => (
    <>
      <path d="M-15-2Q-5-13 8-4L15-10Q12-3 15 4L8 0Q-5 8-15-2z" fill={gold} />
      <path d="M-7-6.5q3 4 0 8M-2-7q3 4 0 8M3-6q2 3 0 6" fill="none" strokeWidth="0.7" />
      <circle cx="-11" cy="-3" r="0.9" fill={INK} />
      <path
        d="M-15 9q3.7-4 7.5 0t7.5 0t7.5 0t7.5 0M-10 13.5q3.3-3 6.6 0t6.6 0t6.6 0"
        fill="none"
        stroke={tone("U", "light")}
        strokeWidth="1.5"
      />
    </>
  ),
  // Raven on a branch
  B: (gold) => (
    <>
      <path d="M-16 11Q0 6 16 12M6 9l6-5" fill="none" stroke={gold} strokeWidth="2" />
      <path d="M-15-7L-8-9Q-5-13-1-10Q2-7 5-3Q11 1 15 9L7 6Q0 9-4 4Q-8 0-8-5z" fill={tone("B", "low")} />
      <path d="M-2-4Q5-1 8 5M0 8v-2M-3 8l1-3" fill="none" />
      <circle cx="-4.6" cy="-8" r="1" fill={PAPER} />
    </>
  ),
  // Flame
  R: (gold) => (
    <>
      <path
        d="M2-17C3-9 13-5 13 5C13 12 7 17 0 17C-7 17-13 12-13 5C-13 0-9-3-7-8Q-5-4-3-3Q1-8 2-17z"
        fill={tone("R", "low")}
      />
      <path d="M1-5C1 0 8 2 7 9C6 13 3 15 0 15C-4 15-7 12-7 8C-7 4-4 4-3 1Q-1 3 0 3Q1 0 1-5z" fill={gold} />
    </>
  ),
  // Oak
  G: (gold) => (
    <>
      <path d="M-2 16Q-1 8-2 2L-8-3M2 16Q1 8 2 2L8-3M-6 16H6" fill="none" stroke={gold} strokeWidth="2.6" />
      <path d="M-5 2Q-14 6-14-2Q-18-9-9-11Q-6-18 0-15Q7-18 9-11Q18-9 14-2Q14 6 5 2Q0 6-5 2z" fill={tone("G", "low")} />
      <path d="M-8-3h0M-3-9h0M4-10h0M8-3h0M0-2h0" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" />
    </>
  ),
  // Two squares woven into a star
  C: () => (
    <g fill="none">
      {[0, 45].map((turn) => (
        <g key={turn} transform={`rotate(${turn})`}>
          <rect x="-11" y="-11" width="22" height="22" strokeWidth="4.4" />
          <rect
            x="-11"
            y="-11"
            width="22"
            height="22"
            stroke={turn === 0 ? GOLD : tone("C", "light")}
            strokeWidth="2.6"
          />
        </g>
      ))}
      <circle r="4" fill={GOLD} />
    </g>
  ),
};

/** The same page with mana signs: large ones with a gold edge, or small ones in a net of gold lines. */
export function IlluminatedSigns({ colors, motif }: SignProps) {
  const id = useId();
  const list = colorList(colors);
  const signs = placeSigns(list, motif);
  const large = motif === "large";
  return (
    <Illuminated colors={colors}>
      {large ? (
        list.map((color, i) => (
          <svg
            key={color}
            x={`${((i + 0.5) * 100) / list.length - 50}%`}
            width="100%"
            height="100%"
            viewBox="-150 -150 300 300"
            overflow="visible"
          >
            <g data-sign={color} fillRule="evenodd" strokeLinejoin="round" opacity="0.8">
              <path
                d={signPath(color, Math.min(150, 860 / list.length))}
                fill={tone(color, "far")}
                stroke={GOLD_DARK}
                strokeWidth="7"
              />
              <path
                d={signPath(color, Math.min(150, 860 / list.length))}
                fill="none"
                stroke={GOLD_LIGHT}
                strokeWidth="3"
              />
            </g>
          </svg>
        ))
      ) : (
        <svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <pattern id={`${id}net`} width="80" height="60" patternUnits="userSpaceOnUse">
            <path d="M0 0L80 60M80 0L0 60" stroke={GOLD_DARK} strokeWidth="1" opacity="0.55" />
            <circle cx="40" cy="30" r="2.4" fill={GOLD} />
          </pattern>
          <rect width={W} height={H} fill={`url(#${id}net)`} />
          <g opacity="0.62">
            <PlacedSigns
              id={id}
              signs={signs.map((s) => ({ ...s, size: 28, turn: 0 }))}
              draw={({ color, size }) => (
                <path d={signPath(color, size)} fillRule="evenodd" fill={tone(color, "far")} />
              )}
            />
          </g>
        </svg>
      )}
    </Illuminated>
  );
}
