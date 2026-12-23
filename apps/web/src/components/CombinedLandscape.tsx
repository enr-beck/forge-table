import type { ReactNode } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { FirSnow } from "./FirSnow.tsx";
import { fir, firSnow } from "./firs.ts";

/**
 * One landscape for a deck with several colours: every colour has its own place in the depth of the picture
 * (sun and fields, mountains, lake, firs on the right bank, dead trees on the left bank), so five parts
 * make all combinations. The sky behind it is drawn by TableBackground.
 */
export function CombinedLandscape({ colors }: { colors: string }) {
  const has = (color: ManaColor) => colors.includes(color);
  return (
    <svg className="combined" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice">
      <g key="base" className="layer scene--c">
        {!has("W") && (
          <>
            <circle className="scene__glow" cx="390" cy="82" r="64" />
            <circle className="scene__light" cx="390" cy="82" r="24" />
          </>
        )}
        <path className="scene__far" d="M0 196Q150 160 310 186T620 174T900 188T1200 170V300H0z" />
      </g>
      {LAYERS.filter((l) => has(l.color)).map((l) => (
        <g key={l.id} className={`layer scene--${l.color.toLowerCase()}`} data-layer={l.id}>
          {l.drawing}
        </g>
      ))}
    </svg>
  );
}

/** Firs on the right bank: x, foot, height. */
const RIGHT_FIRS = {
  back: [
    [742, 266, 62],
    [782, 254, 78],
    [822, 246, 70],
    [866, 238, 88],
    [912, 232, 80],
    [958, 226, 92],
    [1010, 222, 84],
    [1064, 218, 96],
    [1120, 216, 86],
    [1172, 212, 94],
  ],
  middle: [
    [800, 276, 96],
    [858, 264, 122],
    [922, 256, 112],
    [990, 250, 134],
    [1060, 244, 120],
    [1136, 240, 138],
  ],
  front: [
    [880, 284, 150],
    [964, 278, 196],
    [1050, 272, 168],
    [1150, 268, 200],
  ],
} as const;

/**
 * From back to front. Depending on the window only the middle (about x = 200 to 1000) is visible, so what
 * tells the colour stays inside it. Every ground reaches the lower edge: any part can be the front one.
 */
const LAYERS: readonly { id: string; color: ManaColor; drawing: ReactNode }[] = [
  {
    id: "sun",
    color: "W",
    drawing: (
      <>
        <circle className="scene__glow" cx="390" cy="104" r="104" />
        <circle className="scene__glow" cx="390" cy="104" r="68" />
        <circle className="scene__light" cx="390" cy="104" r="38" />
      </>
    ),
  },
  {
    id: "mountains",
    color: "R",
    drawing: (
      <>
        <circle className="scene__glow" cx="640" cy="62" r="84" />
        <path
          className="scene__far"
          d="M0 214l90-62 54 30 84-66 62 54 70-34 84 58 76-40 80 40 90-44 76 36 84-74 72 60 88-56 70 48 120-44V300H0z"
        />
        <path className="scene__mid" d="M430 232L612 62l16 9 14-6 16 8L860 232V300H430z" />
        <path className="scene__lava" d="M614 63l14 9 14-6 14 7-13 36 11 28-20 36 9 32-18-36 7-32-16-30z" />
        <path
          className="scene__near"
          d="M0 246l80-30 70 18 90-34 96 34 110-20 100 22 120-18 110 20 96-30 104 28 100-24 124 26V300H0z"
        />
      </>
    ),
  },
  {
    id: "fields",
    color: "W",
    drawing: (
      <>
        <path className="scene__far" d="M0 196Q190 168 400 200T800 206T1200 190V300H0z" />
        <path className="scene__mid" d="M0 228Q260 200 540 226T1200 216V300H0z" />
        <path className="scene__near" d="M0 266Q330 238 660 258T1200 250V300H0z" />
        <path
          className="scene__line"
          d="M240 300Q400 258 600 264M380 300Q510 270 700 264M540 300Q650 276 810 260M700 300Q800 274 930 258M850 300Q930 276 1060 256"
        />
      </>
    ),
  },
  {
    id: "lake",
    color: "U",
    drawing: (
      <>
        <path className="scene__mid" d="M0 214H1200V300H0z" />
        <path
          className="scene__line"
          d="M340 222h100M310 232h140M352 242h84M560 226h110M620 238h150M500 250h90M720 224h80M820 246h120M180 236h70M960 228h90M660 262h130M400 260h120"
        />
        <path
          className="scene__near"
          d="M0 280q50-16 100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0t100 0V300H0z"
        />
      </>
    ),
  },
  {
    id: "firs",
    color: "G",
    drawing: (
      <>
        <path
          className="scene__far"
          d={`M640 300Q800 226 1200 206V300z${RIGHT_FIRS.back.map(([x, y, h]) => fir(x, y, h)).join("")}`}
        />
        <FirSnow
          ground="M640 300Q800 226 1200 206V300z"
          firs={RIGHT_FIRS.back.map(([x, y, h]) => firSnow(x, y, h)).join("")}
        />
        <path
          className="scene__mid"
          d={`M690 300Q860 250 1200 232V300z${RIGHT_FIRS.middle.map(([x, y, h]) => fir(x, y, h)).join("")}`}
        />
        <FirSnow
          ground="M690 300Q860 250 1200 232V300z"
          firs={RIGHT_FIRS.middle.map(([x, y, h]) => firSnow(x, y, h)).join("")}
        />
        <path
          className="scene__near"
          d={`M740 300Q900 272 1200 258V300z${RIGHT_FIRS.front.map(([x, y, h]) => fir(x, y, h)).join("")}`}
        />
        <FirSnow
          ground="M740 300Q900 272 1200 258V300z"
          firs={RIGHT_FIRS.front.map(([x, y, h]) => firSnow(x, y, h)).join("")}
        />
      </>
    ),
  },
  {
    id: "swamp",
    color: "B",
    drawing: (
      <>
        <path className="scene__mid" d="M0 218Q220 222 380 254T620 300H0z" />
        <path
          className="scene__branch scene__branch--far"
          d="M392 262V162M392 208l-22-26M392 192l22-26M392 176l-12-22M468 276V196M468 236l20-24M468 222l-16-20"
        />
        <path className="scene__line" d="M190 240h130M260 252h150M330 266h170M150 262h110M420 280h150M620 284h110" />
        <path
          className="scene__branch"
          d="M292 288Q298 190 284 70M289 176Q254 152 238 106M260 142l-30-4M288 142Q318 118 326 76M320 98l26-14M285 104l-20-34M190 282Q180 208 196 120M186 206Q216 182 226 146M188 178Q162 158 152 126"
        />
        <path className="scene__near" d="M0 250Q180 252 330 280T520 300H0z" />
      </>
    ),
  },
];
