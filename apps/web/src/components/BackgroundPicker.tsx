import { memo, startTransition, useDeferredValue, useEffect, useId, useState } from "react";
import { BACKGROUND_MOTIFS, BACKGROUND_STYLES, BRIGHTNESS_MAX, type BackgroundSetting } from "../game/backgrounds.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { TableBackground } from "./TableBackground.tsx";

const Picture = memo(TableBackground);

/** The styles, and before "Off" one that changes with every game (phase 062). */
const CHOICES = [...BACKGROUND_STYLES.filter((s) => s !== "off"), "random", "off"] as const;

/** How many pictures are drawn already: the popup opens at once, then one picture after the other appears. */
function useOneByOne(total: number): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (count >= total) return;
    const timer = setTimeout(() => startTransition(() => setCount(count + 1)), 16);
    return () => clearTimeout(timer);
  }, [count, total]);
  return count;
}

/**
 * Settings "Background motif" and "Background style", the styles with a small picture each.
 * Radio buttons, so Tab and the arrow keys work by themselves.
 */
export function BackgroundPicker({
  value,
  colors,
  onChange,
}: {
  value: BackgroundSetting;
  /** The colours the pictures are drawn in. */
  colors: string;
  onChange: (setting: BackgroundSetting) => void;
}) {
  const t = useT();
  const name = useId();
  // The choice shows at once, the small pictures follow.
  const drawnMotif = useDeferredValue(value.motif);
  const drawn = useOneByOne(CHOICES.length);
  return (
    <>
      <fieldset className="bg-motifs" disabled={value.style === "off"}>
        <legend className="bg-picker__title">{t("settings.backgroundMotif")}</legend>
        {BACKGROUND_MOTIFS.map((motif) => (
          <label key={motif} className="setting">
            <input
              type="radio"
              name={`${name}motif`}
              value={motif}
              checked={motif === value.motif}
              onChange={() => onChange({ ...value, motif })}
            />
            <span>{t(`settings.backgroundMotif.${motif}`)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="bg-picker">
        <legend className="bg-picker__title">{t("settings.backgrounds")}</legend>
        {CHOICES.map((style, i) => (
          <label key={style} className="bg-picker__item">
            <input
              type="radio"
              name={name}
              value={style}
              checked={style === value.style}
              onChange={() => onChange({ ...value, style })}
            />
            <span className="bg-picker__picture">
              {style === "random" && <span className="bg-picker__random">?</span>}
              {style !== "random" && i < drawn && (
                <Picture side="you" colors={colors} style={style} motif={drawnMotif} brightness={BRIGHTNESS_MAX} />
              )}
            </span>
            <span>{t(`settings.backgrounds.${style}`)}</span>
          </label>
        ))}
      </fieldset>
    </>
  );
}
