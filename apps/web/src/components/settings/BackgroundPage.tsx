import {
  BLUR_MAX,
  BLUR_STEP,
  BRIGHTNESS_MAX,
  BRIGHTNESS_STEP,
  OPPONENT_HALVES,
  toggleColor,
  type BackgroundLook,
  type BackgroundSetting,
  type OpponentHalf,
} from "../../game/backgrounds.ts";
import type { DrawnCardBack } from "../../game/cardBacks.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { BackgroundPicker } from "../BackgroundPicker.tsx";
import { CardBack } from "../CardBack.tsx";
import { TableBackground } from "../TableBackground.tsx";
import { Select, Slider } from "./controls.tsx";

export interface BackgroundPageProps {
  backgrounds: BackgroundSetting;
  /** What the setting draws now: the same, or the style drawn at random for this game. */
  look: BackgroundLook;
  /** The colours of the own deck at the table, or sample colours. */
  deckColors: string;
  onBackgrounds: (setting: BackgroundSetting) => void;
  brightness: number;
  onBrightness: (percent: number) => void;
  blur: number;
  onBlur: (percent: number) => void;
  opponentHalf: OpponentHalf;
  onOpponentHalf: (half: OpponentHalf) => void;
  /** For the cards in the preview. */
  cardBack: DrawnCardBack;
}

const COLORS = ["W", "U", "B", "R", "G"] as const;

/** Settings page "Background" (phase 063), with a large preview of the own half on top. */
export function BackgroundPage({
  backgrounds,
  look,
  deckColors,
  onBackgrounds,
  brightness,
  onBrightness,
  blur,
  onBlur,
  opponentHalf,
  onOpponentHalf,
  cardBack,
}: BackgroundPageProps) {
  const t = useT();
  const off = backgrounds.style === "off";
  const colors = look.colors ?? deckColors;
  const { style, motif } = backgrounds;
  return (
    <>
      <div className="settings__wide look-preview" aria-hidden="true">
        <TableBackground
          side="you"
          colors={colors}
          style={look.style}
          motif={look.motif}
          brightness={brightness}
          blur={blur}
        />
        {[0, 1, 2].map((i) => (
          <span key={i} className="card card--back look-preview__card">
            <CardBack back={cardBack} />
          </span>
        ))}
      </div>
      <div className="settings__wide">
        <BackgroundPicker value={backgrounds} colors={colors} onChange={onBackgrounds} />
        <p className="settings__hint">{t("settings.backgroundsHint")}</p>
      </div>
      <div className="settings__item">
        <fieldset className="color-picker" disabled={off}>
          <legend className="bg-picker__title">{t("settings.backgroundColors")}</legend>
          <label className="setting">
            <input
              type="checkbox"
              checked={backgrounds.colors === undefined}
              onChange={(e) => onBackgrounds(e.target.checked ? { style, motif } : { style, motif, colors })}
            />
            <span>{t("settings.backgroundColors.deck")}</span>
          </label>
          {COLORS.map((color) => (
            <label key={color} className="color-picker__color" title={t(`settings.color.${color}`)}>
              <input
                type="checkbox"
                aria-label={t(`settings.color.${color}`)}
                checked={colors.includes(color)}
                onChange={() => onBackgrounds({ style, motif, colors: toggleColor(colors, color) })}
              />
              <span className={`mana-symbol mana-symbol--${color.toLowerCase()}`} aria-hidden="true">
                {color}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="settings__hint">{t("settings.backgroundColorsHint")}</p>
      </div>
      <Select
        label={t("settings.opponentHalf")}
        hint={t("settings.opponentHalfHint")}
        value={opponentHalf}
        options={OPPONENT_HALVES.map((value) => ({ value, label: t(`settings.opponentHalf.${value}`) }))}
        onChange={onOpponentHalf}
      />
      <Slider
        label={t("settings.brightness")}
        hint={t("settings.brightnessHint")}
        value={brightness}
        text={t("settings.percent", { percent: brightness })}
        max={BRIGHTNESS_MAX}
        step={BRIGHTNESS_STEP}
        disabled={off && opponentHalf === "off"}
        onChange={onBrightness}
      />
      <Slider
        label={t("settings.blur")}
        hint={t("settings.blurHint")}
        value={blur}
        text={t("settings.percent", { percent: blur })}
        max={BLUR_MAX}
        step={BLUR_STEP}
        disabled={off && opponentHalf === "off"}
        onChange={onBlur}
      />
    </>
  );
}
