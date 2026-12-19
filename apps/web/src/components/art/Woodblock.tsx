import { useId } from "react";
import type { ManaColor } from "@forge-table/protocol";
import { H, INK, PAPER, W, colorList, mix, skyAt, tone } from "./paint.ts";
import { deadTree, ground, polygon, random, round, wave } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

/** The landscape in the manner of a Japanese woodblock print: graded colours, dark outlines, patterned waves. */
export function Woodblock({ colors }: { colors: string }) {
  const id = useId();
  const list = colorList(colors);
  const only = list.length === 1 ? list[0] : undefined;
  const wide = only !== undefined;
  const has = (color: ManaColor) => list.includes(color);
  const cloud = mix(skyAt(list, W / 2, 1), PAPER, 0.6);
  const back = only ?? "C";
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <Sky id={id} colors={list} />
      {has("W") ? (
        <circle cx="390" cy="98" r="62" fill="var(--color-art-red-sun)" />
      ) : (
        <circle cx="390" cy="72" r="34" fill={only ? tone(only, "light") : PAPER} opacity="0.85" />
      )}
      <Cloud x={230} y={112} width={230} fill={cloud} />
      <Cloud x={860} y={52} width={220} fill={cloud} />
      <Cloud x={30} y={54} width={170} fill={cloud} />
      <Hill id={`${id}back`} line={wave(190, 14, 120, 1)} top={tone(back, "low")} fill={tone(back, "far")} />
      {has("R") && <Volcano id={id} />}
      {has("W") && <Fields id={id} />}
      {has("U") && <Sea id={id} boatX={has("W") || has("B") ? 690 : 250} />}
      {has("G") && <Pines id={id} wide={wide} />}
      {has("B") && <Swamp id={id} wide={wide} />}
      {has("C") && <Stones id={id} />}
      <Grain />
    </svg>
  );
}

/** The sky in ten flat steps, as if printed one after the other. */
function Sky({ id, colors }: { id: string; colors: readonly ManaColor[] }) {
  const steps = 9;
  const edge = (step: number) => (Math.max(0, step - 0.5) / steps / 1.35) * H;
  return Array.from({ length: steps + 1 }, (_, step) => (
    <g key={step}>
      <linearGradient id={`${id}sky${step}`}>
        {[0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map((x) => (
          <stop key={x} offset={x} stopColor={skyAt(colors, x * W, step / steps)} />
        ))}
      </linearGradient>
      <rect y={edge(step)} width={W} height={H - edge(step)} fill={`url(#${id}sky${step})`} />
    </g>
  ));
}

function Cloud({ x, y, width, fill }: { x: number; y: number; width: number; fill: string }) {
  return (
    <g fill={fill} opacity="0.5">
      <rect x={x} y={y} width={width} height="11" rx="5.5" />
      <rect x={x + width * 0.18} y={y - 11} width={width * 0.5} height="11" rx="5.5" />
      <rect x={x + width * 0.3} y={y + 11} width={width * 0.62} height="11" rx="5.5" />
    </g>
  );
}

function Hill({
  id,
  line,
  top,
  fill,
  from = 0,
  to = W,
}: {
  id: string;
  line: (x: number) => number;
  top: string;
  fill: string;
  from?: number;
  to?: number;
}) {
  return (
    <>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={top} />
        <stop offset="0.55" stopColor={fill} />
      </linearGradient>
      <path d={polygon(ground(line, from, to))} fill={`url(#${id})`} stroke={INK} strokeWidth="2.2" />
    </>
  );
}

function FineLines({ d, width }: { d: string; width: number }) {
  return <path d={d} fill="none" stroke={INK} strokeWidth={width} strokeLinecap="round" opacity="0.55" />;
}

function Volcano({ id }: { id: string }) {
  const r = random(3);
  const furrows = Array.from({ length: 34 }, () => {
    const x = 440 + r() * 390;
    const y = 118 + Math.abs(x - 630) * 0.5 + r() * 24;
    return `M${round(x)} ${round(y)}l${round((x - 630) * 0.09)} ${round(16 + r() * 16)}`;
  }).join("");
  return (
    <>
      <linearGradient id={`${id}volcano`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={tone("R", "near")} />
        <stop offset="0.45" stopColor={tone("R", "low")} />
        <stop offset="0.85" stopColor={tone("R", "far")} />
      </linearGradient>
      <path
        d="M330 250C470 214 560 130 596 66L612 60 628 66 646 58 664 66C706 134 800 216 950 250V300H330z"
        fill={`url(#${id}volcano)`}
        stroke={INK}
        strokeWidth="2.6"
      />
      <path
        d="M596 66L612 60 628 66 646 58 664 66Q680 96 704 124L690 120 694 142 672 112 668 150 650 110 640 164 628 112 612 148 604 108 584 136 586 112 562 126Q584 94 596 66z"
        fill={PAPER}
        stroke={INK}
        strokeWidth="1.8"
      />
      <FineLines d={furrows} width={1.5} />
      <Hill id={`${id}foot`} line={wave(250, 10, 60, 2)} top={tone("R", "far")} fill={tone("R", "mid")} />
    </>
  );
}

const FIELDS = [
  { depth: "far", line: wave(206, 9, 140, 0.6) },
  { depth: "mid", line: wave(232, 9, 140, 1.7) },
  { depth: "near", line: wave(262, 9, 140, 3) },
] as const;

/** Rice fields with a red gate. */
function Fields({ id }: { id: string }) {
  return (
    <>
      {FIELDS.map(({ depth, line }, i) => {
        const r = random(i + 2);
        let stalks = "";
        for (let x = 10; x < W; x += 15 + i * 4) {
          const y = round(line(x) + 11 + r() * (16 + i * 5));
          stalks += `M${x} ${round(y + 4)}q1-6 0-11M${x} ${y}q4-2 6-7M${x} ${y}q-4-2-6-7`;
        }
        return (
          <g key={depth}>
            <Hill id={`${id}field${i}`} line={line} top={tone("W", "low")} fill={tone("W", depth)} />
            <FineLines d={stalks} width={1.3} />
          </g>
        );
      })}
      <path
        d="M520 250l5-66h8l-2 66zM586 250l-3-66h8l5 66zM516 198h84v8h-84zM504 180q54 10 108 0l4-10q-58 10-116 0z"
        fill="var(--color-art-red-sun)"
        stroke={INK}
        strokeWidth="1.6"
      />
    </>
  );
}

/** Rows of overlapping rings (the pattern "seigaiha") and a boat. */
function Sea({ id, boatX }: { id: string; boatX: number }) {
  const rows = Array.from({ length: 9 }, (_, row) => row);
  const columns = Array.from({ length: Math.ceil(W / 50) + 2 }, (_, column) => column - 1);
  return (
    <>
      <clipPath id={`${id}sea`}>
        <path d={`M0 204H${W}V${H}H0z`} />
      </clipPath>
      <g clipPath={`url(#${id}sea)`}>
        <rect y="208" width={W} height={H - 208} fill={tone("U", "mid")} />
        {rows.map((row) => {
          const fill = mix(tone("U", "low"), tone("U", "near"), row / 9);
          return columns.map((column) => {
            const at = { cx: (column + (row % 2) * 0.5) * 50 + 12, cy: 236 + row * 13 };
            return (
              <g key={`${row} ${column}`}>
                <circle {...at} r="27" fill={fill} stroke={INK} strokeWidth="1.6" />
                <g fill="none" stroke={tone("U", "light")} strokeWidth="2" opacity="0.62">
                  <circle {...at} r="20" />
                  <circle {...at} r="13" />
                  <circle {...at} r="6" />
                </g>
              </g>
            );
          });
        })}
      </g>
      <g stroke={INK} strokeWidth="2" transform={`translate(${boatX} 190)`}>
        <path d="M-4 22q44 16 96 0l8-10q-54 14-112-2z" fill="var(--color-art-wood)" />
        <path d="M40 16V-52" />
        <path d="M14-48h54q8 26 0 50H14q8-24 0-50z" fill={PAPER} />
        <path d="M27-48q7 24 0 50M41-48q7 24 0 50M55-48q7 24 0 50" fill="none" strokeWidth="1" opacity="0.6" />
      </g>
    </>
  );
}

/** The tufts of needles of a pine: x, y, half the width. */
const TUFTS = [
  [-26, -40, 30],
  [28, -52, 30],
  [-14, -68, 26],
  [20, -80, 22],
  [4, -98, 20],
] as const;

function Pine({ x, y, height, flip, fill }: { x: number; y: number; height: number; flip: boolean; fill: string }) {
  const scale = height / 100;
  return (
    <g
      transform={`translate(${x} ${round(y)}) scale(${flip ? -scale : scale} ${scale})`}
      stroke={INK}
      strokeWidth={1.9 / scale}
      strokeLinejoin="round"
    >
      <path d="M-5 0C-10-24 14-40 2-62S2-84 6-92L10-90C6-78 12-72 12-60S2-30 7 0z" fill="var(--color-art-wood)" />
      {TUFTS.map(([tx, ty, w]) => (
        <g key={ty}>
          <path
            d={`M${tx - w} ${ty}q-5-9 5-11q2-9 12-7q6-9 15-3q10-5 14 4q12-2 12 8q8 4 2 9q-${w} 8-${w * 2} 0z`}
            fill={fill}
          />
          <path
            d={[-0.6, -0.2, 0.2, 0.6].map((at) => `M${round(tx + w * at)} ${ty - 2}v-8`).join("")}
            strokeWidth={1 / scale}
            opacity="0.6"
          />
        </g>
      ))}
    </g>
  );
}

function Pines({ id, wide }: { id: string; wide: boolean }) {
  // Beside other colours the bank rises to the right.
  const bank = (base: number) => (x: number) => base + (wide ? 6 * Math.sin(x / 100) : Math.max(0, (960 - x) * 0.2));
  const back = wide ? [60, 170, 330, 470, 640, 760, 900, 1040, 1150] : [790, 880, 985, 1090, 1170];
  const front = wide ? [130, 290, 860, 1010] : [900, 1040];
  const pale = mix(tone("G", "far"), tone("G", "low"), 0.5);
  const strong = mix(tone("G", "mid"), tone("G", "far"), 0.6);
  return (
    <>
      <Hill id={`${id}bank`} line={bank(226)} top={tone("G", "low")} fill={tone("G", "far")} from={wide ? 0 : 660} />
      {back.map((x, i) => (
        <Pine key={x} x={x} y={bank(232)(x)} height={78 + (i % 3) * 14} flip={i % 2 === 0} fill={pale} />
      ))}
      <Hill id={`${id}shore`} line={bank(262)} top={tone("G", "far")} fill={tone("G", "mid")} from={wide ? 0 : 720} />
      {front.map((x, i) => (
        <Pine key={x} x={x} y={bank(272)(x)} height={168 + (i % 2) * 26} flip={i % 2 === 1} fill={strong} />
      ))}
    </>
  );
}

/** x, foot, length of the trunk, its width, seed */
type Tree = readonly [number, number, number, number, number];
const PALE_TREES: readonly Tree[] = [
  [445, 268, 36, 4, 3],
  [80, 262, 44, 5, 21],
];
const DARK_TREES: readonly Tree[] = [[255, 290, 64, 11, 5]];

function Swamp({ id, wide }: { id: string; wide: boolean }) {
  const line = (x: number) => (wide ? 238 : 232 + Math.max(0, (x - 220) * 0.18)) + 6 * Math.sin(x / 70);
  const mist = mix(tone("B", "light"), PAPER, 0.3);
  const trees = (list: readonly Tree[], fill: string) => (
    <path
      d={list.flatMap((tree) => deadTree(...tree).map(polygon)).join("")}
      fill={fill}
      stroke={fill}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  );
  return (
    <>
      <Hill id={`${id}swamp`} line={line} top={tone("B", "low")} fill={tone("B", "mid")} to={wide ? W : 600} />
      {trees(wide ? [...PALE_TREES, [690, 262, 42, 5, 14]] : PALE_TREES, tone("B", "mid"))}
      {trees(wide ? [...DARK_TREES, [930, 290, 66, 10, 8]] : DARK_TREES, INK)}
      <Cloud x={60} y={216} width={260} fill={mist} />
      <Cloud x={330} y={246} width={190} fill={mist} />
      {wide && <Cloud x={620} y={210} width={260} fill={mist} />}
      {wide && <Cloud x={900} y={248} width={230} fill={mist} />}
      <g fill={INK}>
        <Crow x={330} y={50} size={1.1} />
        <Crow x={372} y={70} size={0.8} />
        <Crow x={304} y={84} size={0.7} />
      </g>
    </>
  );
}

function Crow({ x, y, size }: { x: number; y: number; size: number }) {
  return <path transform={`translate(${x} ${y}) scale(${size})`} d="M0 0q8-9 18-4q10-9 20-2q-12 0-18 8q-8-5-20-2z" />;
}

/** Colourless, or nothing seen yet: standing stones on a bare plain. */
function Stones({ id }: { id: string }) {
  return (
    <>
      <path
        d="M470 262l6-84 24-8 10 92zM548 262l5-118 27-10 10 128zM640 262l8-100 24 6 4 94z"
        fill={tone("C", "mid")}
        stroke={INK}
        strokeWidth="2.2"
      />
      <Hill id={`${id}plain`} line={wave(254, 6, 120)} top={tone("C", "mid")} fill={tone("C", "near")} />
    </>
  );
}

/** The grain of the printing block. */
function Grain() {
  const r = random(8);
  let d = "";
  for (let y = 4; y < H; y += 7) d += `M0 ${round(y + r() * 3)}q300 ${round(r() * 8 - 4)} 600 0t600 0`;
  return <path d={d} fill="none" stroke={PAPER} opacity="0.07" />;
}

/** Mana signs as prints in flat steps of colour. */
export function WoodblockSigns({ colors, motif }: SignProps) {
  const id = useId();
  const list = colorList(colors);
  const large = motif === "large";
  const cloud = mix(skyAt(list, W / 2, 1), PAPER, 0.6);
  return (
    <SignPicture>
      <Sky id={id} colors={list} />
      {large && <Cloud x={200} y={62} width={230} fill={cloud} />}
      {large && <Cloud x={790} y={44} width={220} fill={cloud} />}
      {large && <Cloud x={480} y={246} width={250} fill={cloud} />}
      <g opacity={large ? 0.85 : 0.6}>
        <PlacedSigns
          id={id}
          signs={placeSigns(list, motif)}
          draw={({ color, size }) => {
            const d = signPath(color, size);
            return (
              <g fillRule="evenodd" strokeLinejoin="round">
                <linearGradient id={`${id}${color}`} x1="0" y1="0" x2="0" y2="1">
                  {[0, 1, 2, 3, 4].flatMap((i) => {
                    const step = mix(mix(tone(color, "light"), PAPER, 0.3), tone(color, "low"), i / 4.5);
                    return [
                      <stop key={`${i}a`} offset={i / 5} stopColor={step} />,
                      <stop key={`${i}b`} offset={(i + 1) / 5} stopColor={step} />,
                    ];
                  })}
                </linearGradient>
                <path d={d} fill={`url(#${id}${color})`} stroke={INK} strokeWidth={large ? 3 : 1.6} />
              </g>
            );
          }}
        />
      </g>
      <Grain />
    </SignPicture>
  );
}
