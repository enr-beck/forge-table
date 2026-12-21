import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import type { AutoYieldState } from "@forge-table/protocol";
import type { AutoSettings } from "../game/autoSettings.ts";
import { BRIGHTNESS_MAX, BRIGHTNESS_STEP, type BackgroundLook } from "../game/backgrounds.ts";
import type { CardImageStyle } from "../game/cardImages.ts";
import { HAND_ZOOM_MAX, HAND_ZOOM_STEP } from "../game/handZoom.ts";
import type { StackSide } from "../game/stackSide.ts";
import {
  KEYWORD_ICON_STYLES,
  toKeywordIconStyle,
  type KeywordIconLayout,
  type KeywordIconLayouts,
  type KeywordIconStyle,
} from "../game/keywordIcons.ts";
import { LOCALES, type Locale } from "../i18n/index.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { BackgroundPicker } from "./BackgroundPicker.tsx";
import { CardBackPicker } from "./CardBackPicker.tsx";
import type { CardBackDesign } from "../game/cardBacks.ts";
import type { TableOptions } from "../game/tableOptions.ts";
import { SOUND_VOLUME_STEP, type SoundSettings } from "../game/sounds.ts";
import { ModalHead } from "./dialogs/ModalHead.tsx";

/** A switch with its explanation below. */
function Switch({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="settings__item">
      <label className="setting">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      <p className="settings__hint">{hint}</p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings__group">
      <h3 className="modal__subtitle">{title}</h3>
      {children}
    </section>
  );
}

/** All settings in one popup. Every change counts at once; Escape, the button or a click beside it closes. */
export function SettingsDialog({
  auto,
  onAuto,
  cardImages,
  onCardImages,
  standardArt,
  onStandardArt,
  imageStyle,
  onImageStyle,
  keywordIcons,
  onKeywordIcons,
  keywordIconLayouts,
  onKeywordIconLayouts,
  backgrounds,
  previewColors,
  onBackgrounds,
  brightness,
  onBrightness,
  stackSide,
  onStackSide,
  autoYields,
  onStopAutoYield,
  handZoom,
  onHandZoom,
  liftPlayable,
  onLiftPlayable,
  locale,
  onLocale,
  cardBack,
  onCardBack,
  tableOptions,
  onTableOption,
  sound,
  onSound,
  onClose,
}: {
  auto: AutoSettings;
  onAuto: (name: keyof AutoSettings, on: boolean) => void;
  cardImages: boolean;
  onCardImages: (on: boolean) => void;
  standardArt: boolean;
  onStandardArt: (on: boolean) => void;
  imageStyle: CardImageStyle;
  onImageStyle: (style: CardImageStyle) => void;
  keywordIcons: KeywordIconStyle;
  onKeywordIcons: (style: KeywordIconStyle) => void;
  /** Direction and starting corner of each style (all three kept, the chosen one edited). */
  keywordIconLayouts: KeywordIconLayouts;
  onKeywordIconLayouts: (layouts: KeywordIconLayouts) => void;
  backgrounds: BackgroundLook;
  /** Colours of the small pictures of the backgrounds. */
  previewColors: string;
  onBackgrounds: (look: BackgroundLook) => void;
  brightness: number;
  onBrightness: (percent: number) => void;
  stackSide: StackSide;
  onStackSide: (side: StackSide) => void;
  /** Abilities Forge passes for in the running game (phase 018); chosen on the stack, taken back here. */
  autoYields: readonly AutoYieldState[];
  onStopAutoYield: (id: number) => void;
  handZoom: number;
  onHandZoom: (percent: number) => void;
  liftPlayable: boolean;
  onLiftPlayable: (on: boolean) => void;
  locale: Locale;
  onLocale: (locale: Locale) => void;
  /** Our card back (phase 045), shown to everybody at the table. */
  cardBack: CardBackDesign;
  onCardBack: (design: CardBackDesign) => void;
  /** Log order and pile order (phase 047). */
  tableOptions: TableOptions;
  onTableOption: (name: keyof TableOptions, on: boolean) => void;
  /** Sounds at the table (phase 049). */
  sound: SoundSettings;
  onSound: (sound: SoundSettings) => void;
  onClose: () => void;
}) {
  const t = useT();
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <ModalHead
          id="settings-title"
          title={t("settings.title")}
          closeLabel={t("settings.close")}
          onClose={onClose}
          closeRef={closeButton}
        />
        <Group title={t("settings.groupPlay")}>
          {(["autoPay", "autoPass", "autoEndMain", "orderTriggers"] as const).map((name) => (
            <Switch
              key={name}
              label={t(`settings.${name}`)}
              hint={t(`settings.${name}Hint`)}
              on={auto[name]}
              onChange={(on) => onAuto(name, on)}
            />
          ))}
        </Group>
        {autoYields.length > 0 && (
          <Group title={t("stack.autoYields")}>
            <ul className="auto-yields" aria-label={t("stack.autoYields")}>
              {autoYields.map((y) => (
                <li key={y.id} className="auto-yields__row">
                  <span className="auto-yields__text">{y.text}</span>
                  <button
                    type="button"
                    className="button"
                    aria-label={t("stack.autoYieldStopLabel", { text: y.text })}
                    onClick={() => onStopAutoYield(y.id)}
                  >
                    {t("stack.autoYieldStop")}
                  </button>
                </li>
              ))}
            </ul>
          </Group>
        )}
        <Group title={t("settings.groupDisplay")}>
          <Switch
            label={t("settings.cardImages")}
            hint={t("settings.cardImagesHint")}
            on={cardImages}
            onChange={onCardImages}
          />
          <div className="settings__item">
            <label className="lang">
              <span className="lang__label">{t("settings.imageStyle")}</span>
              <select
                value={imageStyle}
                disabled={!cardImages}
                onChange={(e) => onImageStyle(e.target.value === "art" ? "art" : "full")}
              >
                <option value="full">{t("settings.imageStyle.full")}</option>
                <option value="art">{t("settings.imageStyle.art")}</option>
              </select>
            </label>
            <p className="settings__hint">{t("settings.imageStyleHint")}</p>
          </div>
          <Switch
            label={t("settings.standardArt")}
            hint={t("settings.standardArtHint")}
            on={standardArt}
            onChange={onStandardArt}
          />
          <div className="settings__item">
            <label className="lang">
              <span className="lang__label">{t("settings.keywordIcons")}</span>
              <select value={keywordIcons} onChange={(e) => onKeywordIcons(toKeywordIconStyle(e.target.value))}>
                {KEYWORD_ICON_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {t(`settings.keywordIcons.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            {keywordIcons !== "off" && (
              <KeywordLayoutPicker
                layout={keywordIconLayouts[keywordIcons]}
                onChange={(layout) => onKeywordIconLayouts({ ...keywordIconLayouts, [keywordIcons]: layout })}
              />
            )}
            <p className="settings__hint">{t("settings.keywordIconsHint")}</p>
          </div>
          <div className="settings__item">
            <BackgroundPicker value={backgrounds} colors={previewColors} onChange={onBackgrounds} />
            <p className="settings__hint">{t("settings.backgroundsHint")}</p>
          </div>
          <div className="settings__item">
            <CardBackPicker value={cardBack} onChange={onCardBack} />
            <p className="settings__hint">{t("settings.cardBackHint")}</p>
          </div>
          <div className="settings__item">
            <label className="setting">
              <span>{t("settings.brightness")}</span>
              <input
                type="range"
                min={0}
                max={BRIGHTNESS_MAX}
                step={BRIGHTNESS_STEP}
                value={brightness}
                disabled={backgrounds.style === "off"}
                aria-valuetext={t("settings.brightnessValue", { percent: brightness })}
                onChange={(e) => onBrightness(Number(e.target.value))}
              />
              <span className="settings__value" aria-hidden="true">
                {t("settings.brightnessValue", { percent: brightness })}
              </span>
            </label>
            <p className="settings__hint">{t("settings.brightnessHint")}</p>
          </div>
          <div className="settings__item">
            <label className="setting">
              <span>{t("settings.handZoom")}</span>
              <input
                type="range"
                min={0}
                max={HAND_ZOOM_MAX}
                step={HAND_ZOOM_STEP}
                value={handZoom}
                aria-valuetext={t("settings.handZoomValue", { percent: handZoom })}
                onChange={(e) => onHandZoom(Number(e.target.value))}
              />
              <span className="settings__value" aria-hidden="true">
                {t("settings.handZoomValue", { percent: handZoom })}
              </span>
            </label>
            <p className="settings__hint">{t("settings.handZoomHint")}</p>
          </div>
          <Switch
            label={t("settings.liftPlayable")}
            hint={t("settings.liftPlayableHint")}
            on={liftPlayable}
            onChange={onLiftPlayable}
          />
          {(["logNewestFirst", "graveyardFirst", "showRatings"] as const).map((name) => (
            <Switch
              key={name}
              label={t(`settings.${name}`)}
              hint={t(`settings.${name}Hint`)}
              on={tableOptions[name]}
              onChange={(on) => onTableOption(name, on)}
            />
          ))}
          <label className="lang">
            <span className="lang__label">{t("settings.stackSide")}</span>
            <select value={stackSide} onChange={(e) => onStackSide(e.target.value === "right" ? "right" : "left")}>
              <option value="left">{t("settings.stackSide.left")}</option>
              <option value="right">{t("settings.stackSide.right")}</option>
            </select>
          </label>
          <label className="lang">
            <span className="lang__label">{t("lang.label")}</span>
            <select value={locale} onChange={(e) => onLocale(e.target.value === "de" ? "de" : "en")}>
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {t(`lang.${l}`)}
                </option>
              ))}
            </select>
          </label>
        </Group>
        <Group title={t("settings.groupSound")}>
          <Switch
            label={t("settings.sounds")}
            hint={t("settings.soundsHint")}
            on={sound.on}
            onChange={(on) => onSound({ ...sound, on })}
          />
          <div className="settings__item">
            <label className="setting">
              <span>{t("settings.soundVolume")}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={SOUND_VOLUME_STEP}
                value={sound.volume}
                disabled={!sound.on}
                aria-valuetext={t("settings.soundVolumeValue", { percent: sound.volume })}
                onChange={(e) => onSound({ ...sound, volume: Number(e.target.value) })}
              />
              <span className="settings__value" aria-hidden="true">
                {t("settings.soundVolumeValue", { percent: sound.volume })}
              </span>
            </label>
          </div>
        </Group>
      </div>
    </div>
  );
}

/** Direction and starting corner of the keyword icons of the chosen style: three small selects in one row. */
function KeywordLayoutPicker({
  layout,
  onChange,
}: {
  layout: KeywordIconLayout;
  onChange: (layout: KeywordIconLayout) => void;
}) {
  const t = useT();
  return (
    <div className="settings__keyword-layout">
      <label className="lang">
        <span className="lang__label">{t("settings.keywordIcons.direction")}</span>
        <select
          value={layout.direction}
          onChange={(e) =>
            onChange({ ...layout, direction: e.target.value === "vertical" ? "vertical" : "horizontal" })
          }
        >
          <option value="horizontal">{t("settings.keywordIcons.horizontal")}</option>
          <option value="vertical">{t("settings.keywordIcons.vertical")}</option>
        </select>
      </label>
      <label className="lang">
        <span className="lang__label">{t("settings.keywordIcons.side")}</span>
        <select
          value={layout.x}
          onChange={(e) => onChange({ ...layout, x: e.target.value === "right" ? "right" : "left" })}
        >
          <option value="left">{t("settings.keywordIcons.left")}</option>
          <option value="right">{t("settings.keywordIcons.right")}</option>
        </select>
      </label>
      <label className="lang">
        <span className="lang__label">{t("settings.keywordIcons.edge")}</span>
        <select
          value={layout.y}
          onChange={(e) => onChange({ ...layout, y: e.target.value === "top" ? "top" : "bottom" })}
        >
          <option value="top">{t("settings.keywordIcons.top")}</option>
          <option value="bottom">{t("settings.keywordIcons.bottom")}</option>
        </select>
      </label>
    </div>
  );
}
