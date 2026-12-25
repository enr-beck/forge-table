import {
  BLUR_MAX,
  BLUR_STEP,
  BRIGHTNESS_MAX,
  BRIGHTNESS_STEP,
  OPPONENT_HALVES,
  toggleColor,
  type BackgroundLook,
  type BackgroundSetting,
} from "../../game/backgrounds.ts";
import { drawnCardBack } from "../../game/cardBacks.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { BackgroundPicker } from "../BackgroundPicker.tsx";
import { CardBack } from "../CardBack.tsx";
import { TableBackground } from "../TableBackground.tsx";
import { Select, Slider } from "./controls.tsx";
import { useSettings } from "./useSettings.tsx";

const COLORS = ["W", "U", "B", "R", "G"] as const;

/** Settings page "Background" (phase 063), with a large preview of the own half on top. */
export function BackgroundPage({
  look,
  owner,
}: {
  /** What the setting draws now: the same, or the style drawn at random for this game. */
  look: BackgroundLook;
  /** Colours of the own deck at the table, or sample colours, and the player's name. */
  owner: { colors: string; name: string | null };
}) {
  const t = useT();
  const { settings, change } = useSettings();
  const { backgrounds, opponentHalf, brightness, blur } = settings;
  const changeBackgrounds = (setting: BackgroundSetting) => {
    change("backgrounds", setting);
    // Written down too: without a stored choice, loadOpponentHalf goes by the style.
    change("opponentHalf", opponentHalf);
  };
  const off = backgrounds.style === "off";
  const colors = look.colors ?? owner.colors;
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
            <CardBack back={drawnCardBack(settings.cardBack, owner)} />
          </span>
        ))}
      </div>
      <div className="settings__wide">
        <BackgroundPicker value={backgrounds} colors={colors} onChange={changeBackgrounds} />
        <p className="settings__hint">{t("settings.backgroundsHint")}</p>
      </div>
      <div className="settings__item">
        <fieldset className="color-picker" disabled={off}>
          <legend className="bg-picker__title">{t("settings.backgroundColors")}</legend>
          <label className="setting">
            <input
              type="checkbox"
              checked={backgrounds.colors === undefined}
              onChange={(e) => changeBackgrounds(e.target.checked ? { style, motif } : { style, motif, colors })}
            />
            <span>{t("settings.backgroundColors.deck")}</span>
          </label>
          {COLORS.map((color) => (
            <label key={color} className="color-picker__color" title={t(`settings.color.${color}`)}>
              <input
                type="checkbox"
                aria-label={t(`settings.color.${color}`)}
                checked={colors.includes(color)}
                onChange={() => changeBackgrounds({ style, motif, colors: toggleColor(colors, color) })}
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
        onChange={(half) => change("opponentHalf", half)}
      />
      <Slider
        label={t("settings.brightness")}
        hint={t("settings.brightnessHint")}
        value={brightness}
        text={t("settings.percent", { percent: brightness })}
        max={BRIGHTNESS_MAX}
        step={BRIGHTNESS_STEP}
        disabled={off && opponentHalf === "off"}
        onChange={(percent) => change("brightness", percent)}
      />
      <Slider
        label={t("settings.blur")}
        hint={t("settings.blurHint")}
        value={blur}
        text={t("settings.percent", { percent: blur })}
        max={BLUR_MAX}
        step={BLUR_STEP}
        disabled={off && opponentHalf === "off"}
        onChange={(percent) => change("blur", percent)}
      />
    </>
  );
}
