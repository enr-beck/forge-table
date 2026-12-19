import { useId } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { H, W, WHITE, colorList, mix, tone } from "./paint.ts";
import { random, round, type Point } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

const LINE = "var(--color-star-line)";

/** An old star chart: nebulae in the deck colours, a constellation per colour, fine lines of a celestial grid. */
export function StarChart({ colors }: { colors: string }) {
  const id = useId();
  const list = colorList(colors);
  const only = list.length === 1;
  // Narrow halves cut off the sides of the picture: the constellations keep away from them.
  const share = 940 / list.length;
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <Night id={id} />
      {list.map((color, i) => (
        <Nebula
          key={color}
          id={`${id}${color}`}
          color={color}
          x={((i + 0.5) * W) / list.length}
          spread={W / list.length}
        />
      ))}
      <Grid />
      <Stars />
      {list.map((color, i) => (
        <Constellation
          key={color}
          color={color}
          x={only ? 330 : 130 + (i + 0.5) * share}
          y={only ? 140 : 128 + (i % 2) * 26}
          size={only ? 190 : Math.min(165, share * 0.82)}
        />
      ))}
    </svg>
  );
}

function Night({ id }: { id: string }) {
  return (
    <>
      <linearGradient id={`${id}night`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--color-star-night)" />
        <stop offset="1" stopColor="var(--color-star-horizon)" />
      </linearGradient>
      <rect width={W} height={H} fill={`url(#${id}night)`} />
    </>
  );
}

/** Soft clouds: gradients that fade out, no filters. */
function Nebula({ id, color, x, spread }: { id: string; color: ManaColor; x: number; spread: number }) {
  const r = random(color.charCodeAt(0));
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const cx = x + (r() - 0.5) * spread * 1.15;
    return {
      cx: round(cx),
      // The clouds follow a band that rises to the right, like the Milky Way.
      cy: round(205 - (cx / W) * 110 + (r() - 0.5) * 120),
      rx: round((0.2 + r() * 0.3) * Math.max(spread, 320)),
      ry: round(34 + r() * 62),
      fill: `url(#${id}${i % 3 === 0 ? "light" : "low"})`,
    };
  });
  return (
    <g>
      {(["low", "light"] as const).map((t) => (
        <radialGradient key={t} id={`${id}${t}`}>
          <stop offset="0" stopColor={tone(color, t)} stopOpacity={t === "low" ? 0.46 : 0.18} />
          <stop offset="0.45" stopColor={tone(color, t)} stopOpacity={t === "low" ? 0.2 : 0.07} />
          <stop offset="1" stopColor={tone(color, t)} stopOpacity="0" />
        </radialGradient>
      ))}
      {clouds.map((cloud, i) => (
        <ellipse key={i} {...cloud} transform={`rotate(-9 ${cloud.cx} ${cloud.cy})`} />
      ))}
    </g>
  );
}

/** The pole of the grid lies far above the picture. */
const POLE: Point = [600, -460];

function fromPole(degrees: number, radius: number): string {
  const a = (degrees * Math.PI) / 180;
  return `${round(POLE[0] + Math.sin(a) * radius)} ${round(POLE[1] + Math.cos(a) * radius)}`;
}

function Grid() {
  const meridians = Array.from({ length: 21 }, (_, i) => (i - 10) * 6);
  const ticks = Array.from({ length: 121 }, (_, i) => i - 60);
  const circle = (radius: number) => <circle key={radius} cx={POLE[0]} cy={POLE[1]} r={radius} />;
  return (
    <g fill="none" stroke={LINE} strokeWidth="0.8">
      <g opacity="0.2">
        <path d={meridians.map((a) => `M${fromPole(a, 440)}L${fromPole(a, 1000)}`).join("")} />
        {[500, 572, 644, 788, 860].map(circle)}
      </g>
      <g opacity="0.42">
        {circle(716)}
        <path d={ticks.map((a) => `M${fromPole(a, 716)}L${fromPole(a, a % 6 === 0 ? 726 : 721)}`).join("")} />
      </g>
      <path
        d="M-20 262Q600 60 1220 206"
        stroke="var(--color-star-gold)"
        strokeDasharray="7 6"
        strokeWidth="1.1"
        opacity="0.38"
      />
    </g>
  );
}

/** One path per size: a line of length 0 with round ends is a dot. */
function Stars() {
  const r = random(41);
  const dots = (count: number) =>
    Array.from({ length: count }, () => `M${round(r() * W)} ${round(r() * H)}h0`).join("");
  return (
    <g fill="none" stroke={WHITE} strokeLinecap="round">
      <path d={dots(260)} strokeWidth="1" opacity="0.4" />
      <path d={dots(90)} strokeWidth="1.7" opacity="0.6" />
      <path d={dots(22)} strokeWidth="2.6" opacity="0.8" />
    </g>
  );
}

interface Figure {
  /** The figure itself in a 100 x 100 square, drawn faintly behind its stars. */
  readonly shape: string;
  /** Lines from star to star: x and y in turn. */
  readonly lines: readonly (readonly Point[])[];
  /** The stars that shine. */
  readonly bright: readonly Point[];
}

/** "x y, x y, …" as points. */
const points = (text: string): Point[] =>
  text.split(",").map((pair): Point => {
    const [x = 0, y = 0] = pair.trim().split(" ").map(Number);
    return [x, y];
  });

const ring = (count: number, radius: (i: number) => number): Point[] =>
  Array.from({ length: count }, (_, i): Point => {
    const a = (i * 2 * Math.PI) / count;
    return [round(50 + Math.sin(a) * radius(i)), round(50 - Math.cos(a) * radius(i))];
  });
const closed = (list: readonly Point[]): Point[] => [...list, ...list.slice(0, 1)];

const SUN = ring(8, () => 21);
const RAYS = ring(8, (i) => (i % 2 === 0 ? 48 : 38));
const CROWN = ring(9, (i) => 38 + (i % 3) * 4);

const FIGURES: Record<ManaColor, Figure> = {
  W: {
    shape: "M50 29a21 21 0 1 0 0.01 0z",
    lines: [closed(SUN), ...SUN.map((p, i) => [p, RAYS[i] ?? p])],
    bright: RAYS.filter((_, i) => i % 2 === 0),
  },
  // A breaking wave
  U: {
    shape: "M0 80C26 74 34 26 68 16C90 12 102 38 84 50C76 54 66 48 69 40C54 48 54 74 100 82V92H0z",
    lines: [
      points("0 80, 20 70, 33 47, 48 27, 68 16, 87 22, 93 37, 84 50, 72 49, 69 40, 58 52, 61 67, 78 78, 100 82"),
      points("6 92, 24 87, 42 92, 60 87, 80 93"),
    ],
    bright: points("68 16, 33 47, 69 40, 100 82"),
  },
  // A skull
  B: {
    shape: "M50 8C25 8 10 24 10 45C10 58 16 66 26 71V88H74V71C84 66 90 58 90 45C90 24 75 8 50 8z",
    lines: [
      closed(points("50 8, 76 17, 90 43, 74 71, 74 88, 58 88, 42 88, 26 88, 26 71, 10 43, 24 17")),
      closed(points("50 58, 56 70, 44 70")),
    ],
    bright: points("33 47, 67 47, 50 8"),
  },
  // A flame
  R: {
    shape:
      "M54 4C58 24 82 38 82 64C82 83 68 96 50 96C32 96 18 83 18 64C18 50 26 42 32 30C35 38 38 42 43 44C49 33 46 17 54 4z",
    lines: [
      closed(points("54 4, 65 28, 81 54, 79 77, 62 94, 38 94, 20 77, 20 54, 32 30, 43 44, 50 26")),
      points("38 94, 38 76, 52 55, 63 75, 62 94"),
    ],
    bright: points("54 4, 32 30, 81 54, 52 55"),
  },
  // A tree
  G: {
    shape: "M50 4L72 34H62L80 60H67L88 86H56V97H44V86H12L33 60H20L38 34H28z",
    lines: [
      closed(
        points(
          "50 4, 72 34, 62 35, 80 60, 67 61, 88 86, 56 85, 56 98, 44 98, 44 85, 12 86, 33 61, 20 60, 38 35, 28 34",
        ),
      ),
    ],
    bright: points("50 4, 80 60, 12 86, 88 86"),
  },
  // A ring
  C: {
    shape: "M50 8a42 42 0 1 0 0.01 0zM50 24a26 26 0 1 1-0.01 0z",
    lines: [closed(CROWN)],
    bright: CROWN.filter((_, i) => i % 3 === 0),
  },
};

const SPARK = "M0-7Q.7-.7 7 0Q.7 .7 0 7Q-.7 .7-7 0Q-.7-.7 0-7z";

function Constellation({ color, x, y, size }: { color: ManaColor; x: number; y: number; size: number }) {
  const { shape, lines, bright } = FIGURES[color];
  const scale = size / 100;
  const at = ([px, py]: Point) => `${round(x + (px - 50) * scale)} ${round(y + (py - 50) * scale)}`;
  const light = tone(color, "light");
  return (
    <g data-sign={color}>
      <path
        d={shape}
        transform={`translate(${round(x - size / 2)} ${round(y - size / 2)}) scale(${scale})`}
        fill={light}
        opacity="0.09"
      />
      <path
        d={lines.map((line) => `M${line.map(at).join("L")}`).join("")}
        fill="none"
        stroke={mix(light, LINE, 0.25)}
        strokeWidth="1.2"
        opacity="0.6"
      />
      <path
        d={lines
          .flat()
          .map((p) => `M${at(p)}h0`)
          .join("")}
        stroke={light}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {bright.map((p) => (
        <g key={at(p)} transform={`translate(${at(p)})`}>
          <circle r="8" fill={light} opacity="0.2" />
          <path d={SPARK} fill={WHITE} transform="scale(1.25)" />
        </g>
      ))}
    </g>
  );
}

/** Large constellations, or small signs dotted with stars. */
export function StarSigns({ colors, motif }: SignProps) {
  const id = useId();
  const list = colorList(colors);
  const signs = placeSigns(list, motif);
  return (
    <SignPicture>
      <Night id={id} />
      {list.map((color, i) => (
        <Nebula
          key={color}
          id={`${id}${color}`}
          color={color}
          x={((i + 0.5) * W) / list.length}
          spread={W / list.length}
        />
      ))}
      {motif === "large" ? (
        <>
          <Grid />
          <Stars />
          {signs.map((s) => (
            <Constellation key={s.color} color={s.color} x={s.x} y={s.y} size={s.size} />
          ))}
        </>
      ) : (
        <>
          <Stars />
          <PlacedSigns
            id={id}
            signs={signs}
            draw={({ color, size }) => {
              const d = signPath(color, size);
              const light = tone(color, "light");
              return (
                <g fillRule="evenodd">
                  <path d={d} fill={light} opacity="0.16" />
                  <path
                    d={d}
                    fill="none"
                    stroke={light}
                    strokeWidth="1.7"
                    strokeDasharray="0 4.5"
                    strokeLinecap="round"
                    opacity="0.75"
                  />
                  <path d={SPARK} fill={WHITE} transform={`translate(0 ${-size / 2}) scale(.7)`} opacity="0.8" />
                </g>
              );
            }}
          />
        </>
      )}
    </SignPicture>
  );
}
