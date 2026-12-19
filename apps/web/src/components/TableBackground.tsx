import type { ReactNode } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { sceneSlots } from "../game/backgrounds.ts";

/**
 * Background of one half of the table: a landscape per deck colour, side by side. Decoration only.
 * A colour that appears during the game fades in while the others move over (CSS transitions, so every
 * landscape is keyed by its colour).
 */
export function TableBackground({
  side,
  colors,
  enabled,
}: {
  side: "you" | "opponent";
  colors: string;
  enabled: boolean;
}) {
  return (
    <div className={`table-bg table-bg--${side}`} data-colors={enabled ? colors : undefined} aria-hidden="true">
      {enabled &&
        sceneSlots(colors).map((s) => (
          <svg
            key={s.color}
            className={`scene scene--${s.color.toLowerCase()} ${s.fadeLeft ? "scene--fade-left" : ""} ${s.fadeRight ? "scene--fade-right" : ""}`}
            style={{ left: `${s.left}%`, width: `${s.width}%` }}
            viewBox="0 0 600 300"
            preserveAspectRatio="xMidYMax slice"
          >
            {SCENES[s.color]}
          </svg>
        ))}
    </div>
  );
}

/** A fir tree: x = middle, y = foot, h = height. */
function fir(x: number, y: number, h: number): string {
  const w = h * 0.2;
  return (
    `M${x} ${y - h}l${w * 0.6} ${h * 0.36}h${-w * 0.25}l${w * 0.45} ${h * 0.3}h${-w * 0.25}l${w * 0.5} ${h * 0.34}` +
    `h${-w * 2.1}l${w * 0.5} ${-h * 0.34}h${-w * 0.25}l${w * 0.45} ${-h * 0.3}h${-w * 0.25}z`
  );
}

/** A row of firs over the whole width. */
function firs(y: number, h: number, step: number): string {
  let path = "";
  for (let i = 0, x = -5; x < 610; i++, x += step) {
    path += fir(x + ((i * 37) % 11) - 5, y + ((i * 53) % 9), h * (0.75 + ((i * 29) % 10) / 20));
  }
  return path;
}

/** Our own drawings. Colours: CSS classes far / mid / near / light, set per landscape in app.css and theme.css. */
const SCENES: Record<ManaColor, ReactNode> = {
  // Plains: low sun over rolling fields
  W: (
    <>
      <circle className="scene__glow" cx="300" cy="150" r="95" />
      <circle className="scene__light" cx="300" cy="150" r="38" />
      <path className="scene__far" d="M0 190Q90 150 190 178T390 170T600 182V300H0z" />
      <path className="scene__mid" d="M0 222Q130 180 280 212T600 200V300H0z" />
      <path className="scene__near" d="M0 262Q170 222 330 250T600 238V300H0z" />
      <path
        className="scene__line"
        d="M40 300Q170 250 320 262M150 300Q250 266 400 258M290 300Q370 270 490 250M430 300Q490 276 580 254"
      />
    </>
  ),
  // Island: moon over the sea, rocks on the horizon
  U: (
    <>
      <circle className="scene__glow" cx="300" cy="85" r="75" />
      <circle className="scene__light" cx="300" cy="85" r="28" />
      <path className="scene__far" d="M90 180l28-42 18 14 26-46 34 40 20-12 40 46zM440 180l22-26 16 10 18-20 34 36z" />
      <path className="scene__mid" d="M0 178H600V300H0z" />
      <path
        className="scene__line"
        d="M260 192h80M240 204h110M272 216h62M248 230h96M60 206h70M190 222h60M500 212h60M480 238h84M110 244h90"
      />
      <path className="scene__near" d="M0 256q38-18 75 0t75 0t75 0t75 0t75 0t75 0t75 0t75 0V300H0z" />
    </>
  ),
  // Swamp: dead trees in the mist
  B: (
    <>
      <circle className="scene__glow" cx="300" cy="78" r="80" />
      <circle className="scene__light" cx="300" cy="78" r="24" />
      <path className="scene__far" d="M0 200Q70 178 150 194T320 184T470 196T600 182V300H0z" />
      <path
        className="scene__branch scene__branch--far"
        d="M262 230V128M262 176l-24-28M262 160l22-26M262 142l-12-22M374 230V142M374 184l24-26M374 168l-18-22"
      />
      <path className="scene__mid" d="M0 226Q120 210 240 224T460 218T600 226V300H0z" />
      <path className="scene__line" d="M30 238h130M210 246h110M390 240h150M90 258h90M330 262h130" />
      <path
        className="scene__branch"
        d="M112 280Q118 200 106 96M111 190Q80 168 66 128M84 158l-28-4M110 160Q138 138 146 100M141 118l24-14M107 124l-18-30M492 284Q482 210 498 112M488 206Q520 180 530 140M522 164l28-8M490 176Q462 156 452 122M456 138l-22-8M497 132l16-32"
      />
      <path className="scene__near" d="M0 274Q110 256 220 272T430 268T600 276V300H0z" />
    </>
  ),
  // Mountain: peaks and a glowing volcano
  R: (
    <>
      <circle className="scene__glow" cx="300" cy="92" r="92" />
      <path className="scene__far" d="M0 212l64-72 40 34 62-82 56 70 60-30 84 40 70-64 58 52 46-40 60 62V300H0z" />
      <path className="scene__mid" d="M120 270L274 92l14 10 14-6 14 8L480 270z" />
      <path className="scene__lava" d="M276 93l12 9 14-6 12 7-12 34 10 26-18 34 8 30-16-34 6-30-14-28z" />
      <path className="scene__near" d="M0 258l52-44 38 26 48-36 62 52 70-22 66 24 74-46 50 34 62-48 78 58V300H0z" />
    </>
  ),
  // Forest: firs in three layers
  G: (
    <>
      <circle className="scene__glow" cx="300" cy="100" r="90" />
      <circle className="scene__light" cx="300" cy="100" r="26" />
      <path className="scene__far" d={`M0 200Q150 180 300 196T600 188V300H0z${firs(202, 70, 21)}`} />
      <path className="scene__mid" d={`M0 236Q150 222 300 234T600 228V300H0z${firs(238, 100, 37)}`} />
      <path
        className="scene__near"
        d={`M0 276Q150 264 300 274T600 268V300H0z${fir(40, 282, 190)}${fir(104, 286, 130)}${fir(486, 284, 140)}${fir(556, 282, 205)}`}
      />
    </>
  ),
  // Colourless, or nothing seen yet: standing stones on a bare plain
  C: (
    <>
      <circle className="scene__glow" cx="300" cy="170" r="110" />
      <path className="scene__far" d="M0 206Q160 190 310 202T600 196V300H0z" />
      <path
        className="scene__mid"
        d="M196 236l6-84 22-8 8 92zM262 232l4-112 26-10 10 122zM334 234l8-96 24 6 2 90zM404 238l4-62 20-6 8 68z"
      />
      <path className="scene__near" d="M0 238Q150 222 300 234T600 230V300H0z" />
    </>
  ),
};
