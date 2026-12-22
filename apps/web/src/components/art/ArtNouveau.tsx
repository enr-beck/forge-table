import type { ManaColor } from "@forge-table/protocol";
import { H, INK, W, PAPER, colorList, mix, shade, skyAt, tone } from "./paint.ts";
import { bankSlope, ground, landscape, polygon, round, type Part, type Scene } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

const GOLD = "var(--color-art-nouveau-gold)";

/** The landscape as a poster around 1900: flat colours, bold curved outlines, a halo and golden tendrils. */
export function ArtNouveau({ colors }: { colors: string }) {
  const list = colorList(colors);
  const { parts, sun } = landscape(list);
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <Sky colors={list} sun={sun} />
      {parts.map((part, i) => (
        <g key={i} strokeLinejoin="round">
          <path
            d={polygon(bankSlope(part))}
            fill={flat(part)}
            stroke={INK}
            strokeWidth={LARGE.has(part.kind) ? 3.4 : 1.8}
          />
          {(part.kind === "ground" || part.kind === "field" || part.kind === "mist") && <Contours part={part} />}
        </g>
      ))}
      {parts.some((p) => p.kind === "water") && <Waves />}
      <Tendril x={205} />
      <Tendril x={995} mirrored />
    </svg>
  );
}

const LARGE: ReadonlySet<Part["kind"]> = new Set(["ground", "rock", "field", "water", "mist"]);
const flat = ({ color, tone: t }: Part) => mix(tone(color, t), PAPER, t === "far" ? 0.24 : t === "mid" ? 0.14 : 0.05);

/** The rolling line of a hill, repeated below itself. */
function Contours({ part }: { part: Part }) {
  const top = part.points.slice(0, -2);
  if (top.length < 3) return null;
  return [9, 20, 34].map((down, i) => (
    <path
      key={down}
      d={`M${top.map(([x, y]) => `${round(x)} ${round(y + down + 4 * Math.sin(x / 60 + i))}`).join("L")}`}
      fill="none"
      stroke={shade(flat(part), 0.28 - i * 0.07)}
      strokeWidth={2.4 - i * 0.5}
      opacity="0.75"
    />
  ));
}

function Waves() {
  return [232, 250, 268].map((y, row) => (
    <path
      key={y}
      d={polygon(ground((x) => y - 7 * Math.abs(Math.sin((x + row * 30) / 34)), -20, W + 20))}
      fill={mix(tone("U", "mid"), tone("U", "low"), 0.7 - row * 0.28)}
      stroke={INK}
      strokeWidth="2.4"
    />
  ));
}

/** Rays and rings around the sun, on a sky in two flat halves. */
function Sky({ colors, sun }: { colors: readonly ManaColor[]; sun: Scene["sun"] }) {
  const id = `nouveau${colors.join("")}${sun.radius}`;
  const halo = Math.max(sun.radius, 30);
  const light = tone(sun.color, "light");
  const ray = (i: number, count: number) => {
    const at = (n: number) => {
      const a = (n / count) * 2 * Math.PI;
      return `${round(sun.x + Math.cos(a) * 1300)} ${round(sun.y + Math.sin(a) * 1300)}`;
    };
    return `M${sun.x} ${sun.y}L${at(i)}L${at(i + 0.5)}z`;
  };
  return (
    <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={W}>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((x) => (
          <stop key={x} offset={x} stopColor={mix(skyAt(colors, x * W, 0.65), PAPER, 0.16)} />
        ))}
      </linearGradient>
      <rect width={W} height={H} fill={`url(#${id})`} />
      <path d={Array.from({ length: 28 }, (_, i) => ray(i, 28)).join("")} fill={light} opacity="0.16" />
      {sun.radius > 0 && (
        <>
          <circle cx={sun.x} cy={sun.y} r={halo * 2.35} fill={light} fillOpacity="0.18" stroke={GOLD} strokeWidth="3" />
          <circle cx={sun.x} cy={sun.y} r={halo * 2.05} fill="none" stroke={INK} strokeWidth="1.4" />
          {Array.from({ length: 20 }, (_, i) => {
            const a = (i / 20) * 2 * Math.PI;
            return (
              <circle
                key={i}
                cx={round(sun.x + Math.cos(a) * halo * 2.2)}
                cy={round(sun.y + Math.sin(a) * halo * 2.2)}
                r={halo * 0.07}
                fill={GOLD}
              />
            );
          })}
          <circle cx={sun.x} cy={sun.y} r={sun.radius} fill={light} stroke={INK} strokeWidth="3" />
        </>
      )}
      {/* Clouds as long whiplash curves. */}
      <g fill="none" stroke={mix(light, PAPER, 0.4)} strokeWidth="3" strokeLinecap="round" opacity="0.55">
        <path d="M560 58c60-26 120 18 180 0s70-44 104-20s-6 52-28 34s4-32 18-24" />
        <path d="M700 104c60-20 110 14 170-2s76-36 104-14s-8 44-26 28s6-26 16-18" />
        <path d="M20 88c60-24 100 12 160 0s60-40 92-18s-8 46-26 30" />
      </g>
    </>
  );
}

/** A curling plant with buds; the right one is the left one mirrored. */
function Tendril({ x, mirrored = false }: { x: number; mirrored?: boolean }) {
  const stems =
    "M0 300C-6 236 34 214 26 160S-22 96 8 58S72 40 66 72S26 88 34 64M26 160C44 128 84 136 84 162S50 186 52 162M10 236C-16 214-46 224-42 246S-10 262-18 242";
  const leaf = "M0 0C10-18 34-20 48-6C32 6 12 10 0 0z";
  return (
    <g transform={`translate(${x} 0) scale(${mirrored ? -1 : 1} 1)`} strokeLinecap="round" strokeLinejoin="round">
      <path d={stems} fill="none" stroke={INK} strokeWidth="9" />
      <path d={stems} fill="none" stroke={GOLD} strokeWidth="4.6" />
      {[
        [20, 196, -20, 1],
        [6, 92, -160, 0.8],
        [12, 262, -35, 1.1],
        [26, 142, 190, 0.8],
      ].map(([lx, ly, turn, size]) => (
        <path
          key={ly}
          d={leaf}
          transform={`translate(${lx} ${ly}) rotate(${turn}) scale(${size})`}
          fill={GOLD}
          stroke={INK}
          strokeWidth="2"
        />
      ))}
      {[
        [34, 64],
        [52, 162],
        [-18, 242],
      ].map(([cx, cy]) => (
        <circle key={cy} cx={cx} cy={cy} r="7" fill={mix(GOLD, PAPER, 0.5)} stroke={INK} strokeWidth="2" />
      ))}
    </g>
  );
}

/** Mana signs in golden rings with a bold outline. */
export function ArtNouveauSigns({ colors, motif }: SignProps) {
  const list = colorList(colors);
  const large = motif === "large";
  const center = list[Math.floor(list.length / 2)] ?? "C";
  return (
    <SignPicture>
      <Sky colors={list} sun={{ x: W / 2, y: H / 2, radius: 0, color: center }} />
      <PlacedSigns
        id={`nouveau${motif}${colors}`}
        signs={placeSigns(list, motif)}
        draw={({ color, size }) => (
          <g strokeLinejoin="round" fillRule="evenodd">
            {large && (
              <>
                <circle r={size * 0.66} fill={mix(tone(color, "mid"), PAPER, 0.12)} stroke={INK} strokeWidth="11" />
                <circle r={size * 0.66} fill="none" stroke={GOLD} strokeWidth="5.5" />
                <circle r={size * 0.6} fill="none" stroke={GOLD} strokeWidth="1.6" />
              </>
            )}
            <path
              d={signPath(color, size * (large ? 0.86 : 0.95))}
              fill={mix(tone(color, large ? "light" : "low"), PAPER, 0.15)}
              stroke={INK}
              strokeWidth={large ? 4 : 1.8}
            />
          </g>
        )}
      />
    </SignPicture>
  );
}
