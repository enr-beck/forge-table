import { colorSlots, type BackgroundStyle } from "../game/backgrounds.ts";
import { CombinedLandscape } from "./CombinedLandscape.tsx";
import { ManaPattern } from "./ManaPattern.tsx";
import { ManaShape } from "./ManaShape.tsx";
import { SingleLandscape } from "./SingleLandscape.tsx";

/**
 * Background of one half of the table in the deck's colours: a landscape or mana symbols. Decoration only.
 * Everything is keyed by its colour, so a colour that appears during the game fades in (CSS); the pattern
 * is mixed anew and fades in as a whole.
 */
export function TableBackground({
  side,
  colors,
  look,
}: {
  side: "you" | "opponent";
  colors: string;
  look: BackgroundStyle;
}) {
  const on = look !== "off";
  return (
    <div className={`table-bg table-bg--${side}`} data-colors={on ? colors : undefined} aria-hidden="true">
      {look === "symbols" && (
        <>
          <Sky colors={colors} />
          {colorSlots(colors).map(({ color, center }) => (
            <ManaShape key={color} color={color} center={center} />
          ))}
        </>
      )}
      {look === "pattern" && (
        <>
          <Sky colors={colors} />
          <ManaPattern key={colors} colors={colors} />
        </>
      )}
      {look === "landscapes" &&
        (colors.length > 1 ? (
          <>
            <Sky colors={colors} />
            <CombinedLandscape colors={colors} />
          </>
        ) : (
          <SingleLandscape key={colors} color={colorSlots(colors)[0]?.color ?? "C"} />
        ))}
    </div>
  );
}

/** The sky colours side by side, blending into each other: each one lies on top of those before it. */
function Sky({ colors }: { colors: string }) {
  return colorSlots(colors).map(({ color, left }, i) => (
    <div
      key={color}
      className={`sky scene--${color.toLowerCase()} ${i > 0 ? "sky--blend" : ""}`}
      style={{ left: `${left}%` }}
    />
  ));
}
