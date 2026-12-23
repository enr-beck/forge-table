import type { CSSProperties } from "react";
import { useSeason } from "../game/season.ts";

/**
 * The drawings of the seasonal look (phase 082): snow, a fir garland, fireworks and a hat. When which one shows is
 * decided in game/season.ts; colours in theme.css. All of it lies behind the cards and never takes clicks.
 */

/** A number from 0 to 1 that is the same on every visit. */
const scatter = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const round = (n: number) => Number(n.toFixed(1));

/**
 * Three sheets of flakes, near ones larger and faster. Each is one element with a repeating picture that moves by
 * exactly one repetition, so the browser only shifts three layers, however many flakes there are.
 */
const SHEETS = [
  { width: 230, height: 420, seconds: 26, flakes: 13, size: 1.2 },
  { width: 310, height: 560, seconds: 20, flakes: 11, size: 2 },
  { width: 430, height: 700, seconds: 14, flakes: 8, size: 3 },
].map(({ width, height, seconds, flakes, size }, k) => ({
  "--snow-w": `${width}px`,
  "--snow-h": `${height}px`,
  animationDuration: `${seconds}s`,
  backgroundImage: Array.from({ length: flakes }, (_, i) => {
    const x = round(size + 1 + scatter(i, k) * (width - 2 * size - 2));
    const y = round(size + 1 + scatter(i, k + 10) * (height - 2 * size - 2));
    const r = round(size * (0.7 + scatter(i, k + 20) * 0.5));
    return `radial-gradient(circle at ${x}px ${y}px, var(--color-snow) ${round(r * 0.5)}px, transparent ${round(r + 0.4)}px)`;
  }).join(","),
})) as CSSProperties[];

function Snowfall() {
  return (
    <div className="snowfall">
      {SHEETS.map((style, i) => (
        <div key={i} className="snowfall__sheet" style={style} />
      ))}
    </div>
  );
}

/** Snow lying along the lower edge, in soft drifts that repeat every 480 px. */
const DRIFT = 480;
const drift = (down: number) => {
  const wave = (x: number, n: number, shift: number) => Math.sin((x / DRIFT) * n * 2 * Math.PI + shift);
  const top = (x: number) => 11 + down - 3.5 * wave(x, 1, 2) - 3 * wave(x, 3, 0) - 2 * wave(x, 7, 1);
  return `M0 26${Array.from({ length: DRIFT / 8 + 1 }, (_, i) => `L${i * 8} ${round(top(i * 8))}`).join("")}V26z`;
};
const DRIFT_TOP = drift(0);
const DRIFT_SHADE = drift(6);

function SnowDrift() {
  return (
    <svg className="snow-drift" width="100%" height="26">
      <pattern id="snow-drift" width={DRIFT} height="26" patternUnits="userSpaceOnUse">
        <path d={DRIFT_TOP} fill="var(--color-snow)" />
        <path d={DRIFT_SHADE} fill="var(--color-snow-shade)" />
      </pattern>
      <rect width="100%" height="26" fill="url(#snow-drift)" />
    </svg>
  );
}

/** Garland: one arc of 260 px between two bows, repeated over the whole width. */
const ARC = 260;
const GARLAND_H = 64;
const hang = (x: number) => 6 + 26 * (1 - ((((x % ARC) + ARC) % ARC) / (ARC / 2) - 1) ** 2);
/** Needles to both sides; some reach over the ends of the arc, where the next one goes on. */
const needles = (k: number, length: number) =>
  Array.from({ length: Math.floor((ARC + 40) / 3) }, (_, i) => {
    const x = i * 3 - 20;
    const n = ((x % ARC) + ARC) % ARC; // the same needles at both ends
    const down = Math.floor(n / 3) % 2 === 0 ? 1 : -1;
    const angle = 0.5 + scatter(n, k) * 1.2;
    const l = length * (0.7 + scatter(n, k + 1) * 0.5);
    const y = hang(x) + (scatter(n, k + 2) - 0.5) * 6;
    return `M${round(x)} ${round(y)}l${round(Math.cos(angle) * l * (scatter(n, k + 3) < 0.5 ? -1 : 1))} ${round(Math.sin(angle) * l * down)}`;
  }).join("");
const NEEDLES = [
  { d: needles(1, 15), stroke: "var(--color-garland-dark)", strokeWidth: 2.6 },
  { d: needles(11, 13), stroke: "var(--color-garland)", strokeWidth: 2 },
  { d: needles(21, 10), stroke: "var(--color-garland-light)", strokeWidth: 1.4 },
];
/** Every third place on the arc holds a bauble, the others a light. */
const PLACES = Array.from({ length: 9 }, (_, i) => {
  const x = 26 + i * 26;
  return { x, y: hang(x) + (i % 2 === 0 ? 4 : -2), kind: i % 3 === 1 ? "bauble" : "light", i };
});

function Garland() {
  return (
    <div className="garland">
      <svg width="100%" height={GARLAND_H}>
        <defs>
          {["gold", "red"].map((name) => (
            <radialGradient key={name} id={`bauble-${name}`} cx="0.35" cy="0.3">
              <stop offset="0" stopColor={`var(--color-bauble-${name}-light)`} />
              <stop offset="0.45" stopColor={`var(--color-bauble-${name})`} />
              <stop offset="1" stopColor={`var(--color-bauble-${name}-dark)`} />
            </radialGradient>
          ))}
          <pattern id="garland" width={ARC} height={GARLAND_H} patternUnits="userSpaceOnUse">
            <g fill="none" strokeLinecap="round">
              {NEEDLES.map((n) => (
                <path key={n.stroke} {...n} />
              ))}
            </g>
            {PLACES.filter((p) => p.kind === "bauble").map(({ x, y, i }) => (
              <g key={x}>
                <circle cx={x} cy={y + 10} r="7.5" fill={`url(#bauble-${i % 2 === 0 ? "red" : "gold"})`} />
                <rect x={x - 2} y={y + 0.5} width="4" height="3" fill="var(--color-bauble-gold)" />
              </g>
            ))}
            <Bow x={0} />
            <Bow x={ARC} />
          </pattern>
        </defs>
        <rect width="100%" height={GARLAND_H} fill="url(#garland)" />
      </svg>
      {/* The lights in two layers that glow in turn */}
      {[0, 1].map((half) => (
        <svg key={half} className="garland__lights" width="100%" height={GARLAND_H}>
          <pattern id={`garland-lights-${half}`} width={ARC} height={GARLAND_H} patternUnits="userSpaceOnUse">
            {PLACES.filter((p) => p.kind === "light" && Math.floor(p.i / 2) % 2 === half).map(({ x, y }) => (
              <g key={x} fill="var(--color-garland-glow)">
                <circle cx={x} cy={y} r="9" opacity="0.28" />
                <circle cx={x} cy={y} r="2.6" fill="var(--color-garland-lamp)" />
              </g>
            ))}
          </pattern>
          <rect width="100%" height={GARLAND_H} fill={`url(#garland-lights-${half})`} />
        </svg>
      ))}
    </div>
  );
}

function Bow({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 9)`} stroke="var(--color-bauble-red-dark)">
      <path d="M-2 4L-13 34l7-3 4 6L2 6zM2 4L13 34l-7-3-4 6L-2 6z" fill="var(--color-bow-shade)" />
      <path d="M0 3C-8-10-26-10-24 3S-8 14 0 3zM0 3C8-10 26-10 24 3S8 14 0 3z" fill="var(--color-bauble-red)" />
      <circle cy="3" r="5" fill="var(--color-bauble-gold)" />
    </g>
  );
}

/** Where the rockets burst (percent of the width and height), how large, and when. */
const BURSTS = [
  { left: 32, top: 28, size: 190, color: 1, delay: 0 },
  { left: 50, top: 18, size: 140, color: 2, delay: 1.3 },
  { left: 17, top: 48, size: 120, color: 3, delay: 2.4 },
  { left: 61, top: 40, size: 170, color: 4, delay: 3.3 },
  { left: 43, top: 56, size: 100, color: 5, delay: 4.4 },
  { left: 94, top: 22, size: 120, color: 1, delay: 5.1 },
];
const RAYS = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * 2 * Math.PI;
  const length = 42 * (0.8 + scatter(i, 40) * 0.25);
  const [x, y] = [Math.cos(angle), Math.sin(angle)];
  return {
    d: `M${round(x * 12)} ${round(y * 12)}Q${round(x * length * 0.7)} ${round(y * length * 0.7 - 1.5)} ${round(x * length)} ${round(y * length + 6)}`,
    x: round(x * length),
    y: round(y * length + 6),
  };
});

function Fireworks() {
  return (
    <div className="fireworks">
      {BURSTS.map(({ left, top, size, color, delay }) => (
        <svg
          key={left}
          className="fireworks__burst"
          viewBox="-50 -50 100 100"
          width={size}
          height={size}
          style={{
            left: `${left}%`,
            top: `${top}%`,
            color: `var(--color-firework-${color})`,
            animationDelay: `${delay}s`,
          }}
        >
          <circle r="48" fill="currentColor" opacity="0.1" />
          {RAYS.map(({ d, x, y }) => (
            <g key={d}>
              <path d={d} fill="none" stroke="currentColor" strokeLinecap="round" opacity="0.75" />
              <circle cx={x} cy={y} r="1.3" fill="currentColor" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/**
 * Snow on every upper edge of a drawing, with a ragged lower rim: what the drawing covers minus the same moved down.
 * The plain landscapes use it (app.css, [data-season]).
 */
export function SnowFilters() {
  return (
    <svg className="snow-filters" width="0" height="0" aria-hidden="true">
      {[
        { id: "snowcap", depth: 15, ragged: 26, grain: 0.045 },
        { id: "snowcap-thin", depth: 9, ragged: 16, grain: 0.07 },
      ].map(({ id, depth, ragged, grain }) => (
        <filter key={id} id={id} x="0" y="-5%" width="100%" height="110%" colorInterpolationFilters="sRGB">
          <feOffset in="SourceAlpha" dy={depth} result="down" />
          <feTurbulence type="fractalNoise" baseFrequency={grain} numOctaves="2" seed="4" result="noise" />
          <feDisplacementMap
            in="down"
            in2="noise"
            scale={ragged}
            xChannelSelector="R"
            yChannelSelector="G"
            result="rough"
          />
          <feComposite in="SourceAlpha" in2="rough" operator="out" result="edge" />
          <feFlood floodColor="var(--color-snow)" result="white" />
          <feComposite in="white" in2="edge" operator="in" result="cap" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="cap" />
          </feMerge>
        </filter>
      ))}
    </svg>
  );
}

/** Over the landscape of the start page. */
export function StartSeason() {
  const season = useSeason();
  if (season === null) return null;
  return (
    <div className="season" aria-hidden="true">
      <Snowfall />
      {season === "newyear" && <Fireworks />}
      <SnowDrift />
      {season === "christmas" && <Garland />}
    </div>
  );
}

/** Between the background and the cards of both halves of the table; snow lies on the phase bar. */
export function TableSeason() {
  const season = useSeason();
  if (season === null) return null;
  return (["opponent", "you"] as const).map((side) => (
    <div key={side} className={`season season--table season--${side}`} aria-hidden="true">
      <Snowfall />
      {season === "newyear" && <Fireworks />}
      {side === "opponent" && <SnowDrift />}
      {side === "opponent" && season === "christmas" && <Garland />}
    </div>
  ));
}

/** A red hat on the own life total over Christmas. */
export function SeasonHat() {
  if (useSeason() !== "christmas") return null;
  return (
    <svg className="season-hat" viewBox="0 0 60 44" aria-hidden="true">
      <path
        d="M8 34C10 14 26 2 40 6C50 9 54 16 53 24C48 18 44 17 41 19L46 34z"
        fill="var(--color-bauble-red)"
        stroke="var(--color-bauble-red-dark)"
        strokeWidth="1.5"
      />
      <rect x="4" y="30" width="46" height="11" rx="5.5" fill="var(--color-snow)" />
      <circle cx="53" cy="26" r="6" fill="var(--color-snow)" />
    </svg>
  );
}
