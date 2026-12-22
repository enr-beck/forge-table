import { memo, type ComponentType, type CSSProperties } from "react";
import {
  BRIGHTNESS_DEFAULT,
  blurPx,
  brightnessShades,
  colorSlots,
  type BackgroundMotif,
  type BackgroundStyle,
} from "../game/backgrounds.ts";
import { ArtNouveau, ArtNouveauSigns } from "./art/ArtNouveau.tsx";
import { Blueprint, BlueprintSigns } from "./art/Blueprint.tsx";
import { Illuminated, IlluminatedSigns } from "./art/Illuminated.tsx";
import { MapSigns, OldMap } from "./art/OldMap.tsx";
import { PaperCut, PaperCutSigns } from "./art/PaperCut.tsx";
import { PixelArt, PixelSigns } from "./art/PixelArt.tsx";
import type { SignProps } from "./art/signs.ts";
import { GlassSigns, StainedGlass } from "./art/StainedGlass.tsx";
import { StarChart, StarSigns } from "./art/StarChart.tsx";
import { Watercolor, WatercolorSigns } from "./art/Watercolor.tsx";
import { Woodblock, WoodblockSigns } from "./art/Woodblock.tsx";
import { CombinedLandscape } from "./CombinedLandscape.tsx";
import { ManaPattern } from "./ManaPattern.tsx";
import { ManaShape } from "./ManaShape.tsx";
import { SingleLandscape } from "./SingleLandscape.tsx";

interface Art {
  readonly Landscape: ComponentType<{ colors: string }>;
  readonly Signs: ComponentType<SignProps>;
}

/** The drawn styles. memo: they consist of many shapes and only change with the colours. */
const ART: Record<Exclude<BackgroundStyle, "plain" | "off">, Art> = {
  woodblock: { Landscape: memo(Woodblock), Signs: memo(WoodblockSigns) },
  pixels: { Landscape: memo(PixelArt), Signs: memo(PixelSigns) },
  map: { Landscape: memo(OldMap), Signs: memo(MapSigns) },
  glass: { Landscape: memo(StainedGlass), Signs: memo(GlassSigns) },
  stars: { Landscape: memo(StarChart), Signs: memo(StarSigns) },
  papercut: { Landscape: memo(PaperCut), Signs: memo(PaperCutSigns) },
  manuscript: { Landscape: memo(Illuminated), Signs: memo(IlluminatedSigns) },
  nouveau: { Landscape: memo(ArtNouveau), Signs: memo(ArtNouveauSigns) },
  watercolor: { Landscape: memo(Watercolor), Signs: memo(WatercolorSigns) },
  blueprint: { Landscape: memo(Blueprint), Signs: memo(BlueprintSigns) },
};

/**
 * Background of one half of the table in the deck's colours: a landscape or mana signs, in one of several
 * styles. Decoration only.
 */
export function TableBackground({
  side,
  colors,
  style,
  motif,
  brightness = BRIGHTNESS_DEFAULT,
  blur = 0,
}: {
  side: "you" | "opponent";
  colors: string;
  style: BackgroundStyle;
  motif: BackgroundMotif;
  /** Setting "Background brightness", in percent. */
  brightness?: number;
  /** Setting "Blur", in percent. */
  blur?: number;
}) {
  const { shade, dim } = brightnessShades(brightness);
  return (
    <div
      className={`table-bg table-bg--${side}`}
      data-colors={style === "off" ? undefined : colors}
      data-style={style}
      data-motif={style === "off" ? undefined : motif}
      style={{ "--bg-shade": shade, "--bg-dim": dim } as CSSProperties}
      aria-hidden="true"
    >
      {style !== "off" && (
        <div
          className={`table-bg__picture ${blur > 0 ? "table-bg__picture--blurred" : ""}`}
          style={{ "--bg-blur": `${blurPx(blur)}px` } as CSSProperties}
        >
          {style === "plain" ? (
            <Plain colors={colors} motif={motif} />
          ) : (
            <Drawn art={ART[style]} colors={colors} motif={motif} />
          )}
        </div>
      )}
    </div>
  );
}

/** The key draws the picture anew when the colours change, so it fades in as a whole. */
function Drawn({ art: { Landscape, Signs }, colors, motif }: { art: Art; colors: string; motif: BackgroundMotif }) {
  return motif === "landscape" ? (
    <Landscape key={colors} colors={colors} />
  ) : (
    <Signs key={colors} colors={colors} motif={motif} />
  );
}

/** The plain landscape of a deck's colours outside the table, e.g. behind the start page's title (phase 055). */
export function DeckLandscape({ colors }: { colors: string }) {
  return <Plain colors={colors} motif="landscape" />;
}

/**
 * Everything is keyed by its colour, so a colour that appears during the game fades in (CSS); the pattern
 * is mixed anew and fades in as a whole.
 */
function Plain({ colors, motif }: { colors: string; motif: BackgroundMotif }) {
  if (motif === "landscape" && colors.length <= 1) {
    return <SingleLandscape key={colors} color={colorSlots(colors)[0]?.color ?? "C"} />;
  }
  return (
    <>
      <Sky colors={colors} />
      {motif === "landscape" && <CombinedLandscape colors={colors} />}
      {motif === "large" &&
        colorSlots(colors).map(({ color, center }) => <ManaShape key={color} color={color} center={center} />)}
      {motif === "pattern" && <ManaPattern key={colors} colors={colors} />}
    </>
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
