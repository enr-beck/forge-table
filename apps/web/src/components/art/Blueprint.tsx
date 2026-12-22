import type { ManaColor } from "@forge-table/protocol";
import { H, W, WHITE, colorList, mix, skyAt, tone } from "./paint.ts";
import { bankSlope, landscape, polygon, type Part } from "./shapes.ts";
import { PlacedSigns, SignPicture } from "./PlacedSigns.tsx";
import { placeSigns, signPath, type SignProps } from "./signs.ts";

const SHEET = "var(--color-art-blueprint)";

/** Lines are chalky white with a touch of the deck's colour. */
const line = (color: ManaColor) => mix(WHITE, tone(color, "light"), 0.7);
const area = ({ color, tone: t }: Part) =>
  mix(SHEET, tone(color, t === "near" ? "mid" : "low"), t === "far" ? 0.22 : 0.34);

/** The landscape as a technical drawing: thin lines on blue paper, with a grid and construction lines. */
export function Blueprint({ colors }: { colors: string }) {
  const list = colorList(colors);
  const { parts, sun } = landscape(list);
  const light = line(sun.color);
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
      <Sheet id={`blueprint${colors}`} colors={list} />
      <g fill="none" stroke={light}>
        <circle cx={sun.x} cy={sun.y} r={sun.radius} strokeWidth="1.8" />
        <circle cx={sun.x} cy={sun.y} r={sun.radius * 1.5} strokeDasharray="7 5" opacity="0.7" />
        <circle cx={sun.x} cy={sun.y} r={sun.radius * 2.1} strokeDasharray="2 5" opacity="0.5" />
        {/* Centre lines, drawn as long and short dashes. */}
        <path
          d={`M${sun.x - sun.radius * 2.6} ${sun.y}h${sun.radius * 5.2}M${sun.x} ${sun.y - sun.radius * 2.6}v${sun.radius * 5.2}`}
          strokeDasharray="14 4 3 4"
          opacity="0.6"
        />
      </g>
      {parts.map((part, i) => (
        <path
          key={i}
          d={polygon(bankSlope(part))}
          fill={area(part)}
          stroke={line(part.color)}
          strokeWidth={part.tone === "near" ? 1.7 : part.tone === "mid" ? 1.3 : 0.9}
          strokeOpacity={part.tone === "far" ? 0.55 : 0.9}
          strokeLinejoin="round"
        />
      ))}
      <Measures color={line(list[0] ?? "C")} />
    </svg>
  );
}

/** Paper in blue, a little towards the deck's colours, with a fine and a coarse grid. */
function Sheet({ id, colors }: { id: string; colors: readonly ManaColor[] }) {
  const lines = (step: number) =>
    [
      ...Array.from({ length: W / step + 1 }, (_, i) => `M${i * step} 0V${H}`),
      ...Array.from({ length: H / step + 1 }, (_, i) => `M0 ${i * step}H${W}`),
    ].join("");
  return (
    <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={W}>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((x) => (
          <stop key={x} offset={x} stopColor={mix(SHEET, skyAt(colors, x * W, 0.5), 0.42)} />
        ))}
      </linearGradient>
      <rect width={W} height={H} fill={`url(#${id})`} />
      <path d={lines(15)} stroke={WHITE} strokeWidth="0.5" opacity="0.1" />
      <path d={lines(75)} stroke={WHITE} strokeWidth="0.9" opacity="0.2" />
    </>
  );
}

/** Dimension lines with arrows, as on a building plan. */
function Measures({ color }: { color: string }) {
  const across = (x: number, y: number, length: number) =>
    `M${x} ${y}h${length}M${x} ${y - 8}v16M${x + length} ${y - 8}v16M${x + 9} ${y - 4}l-9 4l9 4M${x + length - 9} ${y - 4}l9 4l-9 4`;
  const down = (x: number, y: number, length: number) =>
    `M${x} ${y}v${length}M${x - 8} ${y}h16M${x - 8} ${y + length}h16M${x - 4} ${y + 9}l4-9l4 9M${x - 4} ${y + length - 9}l4 9l4-9`;
  return (
    <path
      d={across(520, 30, 210) + across(800, 62, 150) + down(1000, 40, 130) + down(235, 60, 110)}
      fill="none"
      stroke={color}
      strokeWidth="1.1"
      opacity="0.65"
    />
  );
}

/** Mana signs as constructions: outline, hatching and centre lines. */
export function BlueprintSigns({ colors, motif }: SignProps) {
  const list = colorList(colors);
  const large = motif === "large";
  const id = `blueprint${motif}${colors}`;
  return (
    <SignPicture>
      <Sheet id={id} colors={list} />
      <PlacedSigns
        id={id}
        signs={placeSigns(list, motif)}
        draw={({ color, size }) => (
          <g fill="none" stroke={line(color)} strokeLinejoin="round">
            {large && (
              <>
                <circle r={size * 0.56} strokeDasharray="7 5" opacity="0.55" />
                <rect x={-size * 0.5} y={-size * 0.5} width={size} height={size} strokeDasharray="2 5" opacity="0.5" />
                <path
                  d={`M${-size * 0.62} 0H${size * 0.62}M0 ${-size * 0.62}V${size * 0.62}`}
                  strokeDasharray="14 4 3 4"
                  opacity="0.6"
                />
              </>
            )}
            <path
              d={signPath(color, size)}
              fill={tone(color, "low")}
              fillOpacity="0.4"
              fillRule="evenodd"
              strokeWidth={large ? 2.2 : 1.1}
              opacity={large ? 1 : 0.8}
            />
          </g>
        )}
      />
    </SignPicture>
  );
}
