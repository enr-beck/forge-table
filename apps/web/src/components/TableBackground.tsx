import { memo, type ComponentType, type CSSProperties } from "react";
import { BRIGHTNESS_DEFAULT, brightnessShades, colorSlots, type BackgroundStyle } from "../game/backgrounds.ts";
import { OldMap } from "./art/OldMap.tsx";
import { PixelArt } from "./art/PixelArt.tsx";
import { StainedGlass } from "./art/StainedGlass.tsx";
import { Woodblock } from "./art/Woodblock.tsx";
import { CombinedLandscape } from "./CombinedLandscape.tsx";
import { ManaPattern } from "./ManaPattern.tsx";
import { ManaShape } from "./ManaShape.tsx";
import { SingleLandscape } from "./SingleLandscape.tsx";

/** The drawn styles. memo: they consist of many shapes and only change with the colours. */
const ART: Partial<Record<BackgroundStyle, ComponentType<{ colors: string }>>> = {
  woodblock: memo(Woodblock),
  pixels: memo(PixelArt),
  map: memo(OldMap),
  glass: memo(StainedGlass),
};

/**
 * Background of one half of the table in the deck's colours: a landscape in one of several styles, or mana
 * symbols. Decoration only.
 * Everything is keyed by its colour, so a colour that appears during the game fades in (CSS); the pattern
 * is mixed anew and fades in as a whole.
 */
export function TableBackground({
  side,
  colors,
  look,
  brightness = BRIGHTNESS_DEFAULT,
}: {
  side: "you" | "opponent";
  colors: string;
  look: BackgroundStyle;
  /** Setting "Background brightness", in percent. */
  brightness?: number;
}) {
  const on = look !== "off";
  const { shade, dim } = brightnessShades(brightness);
  const Art = ART[look];
  return (
    <div
      className={`table-bg table-bg--${side}`}
      data-colors={on ? colors : undefined}
      style={{ "--bg-shade": shade, "--bg-dim": dim } as CSSProperties}
      aria-hidden="true"
    >
      {Art && <Art key={colors} colors={colors} />}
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
