import type { CardNameLanguage } from "../game/cardNames.ts";
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { AutoYieldState } from "@forge-table/protocol";
import type { AutoSettings } from "../game/autoSettings.ts";
import type { CardImageStyle } from "../game/cardImages.ts";
import { HAND_ZOOM_MAX, HAND_ZOOM_STEP } from "../game/handZoom.ts";
import { loadSettingsPage, saveSettingsPage, SETTINGS_PAGES, type SettingsPage } from "../game/settingsPages.ts";
import type { StackSide } from "../game/stackSide.ts";
import {
  KEYWORD_ICON_STYLES,
  type KeywordIconLayout,
  type KeywordIconLayouts,
  type KeywordIconStyle,
} from "../game/keywordIcons.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { CardBackPage, type CardBackPageProps } from "./settings/CardBackPage.tsx";
import type { TableOptions } from "../game/tableOptions.ts";
import { DRAWN_PLACES, type DrawnPlace } from "../game/drawnCards.ts";
import { TIMING_RANGES, type Timings } from "../game/timings.ts";
import { BackgroundPage, type BackgroundPageProps } from "./settings/BackgroundPage.tsx";
import { Select, Slider, Switch } from "./settings/controls.tsx";
import { GeneralPage, type GeneralPageProps } from "./settings/GeneralPage.tsx";
import { SoundPage, type SoundPageProps } from "./settings/SoundPage.tsx";
import { ModalHead } from "./dialogs/ModalHead.tsx";
import { resetPanelPositions } from "../game/panelPosition.ts";

/** All settings in one popup, a tab per page. Every change counts at once; Escape, the button or a click beside it closes. */
export function SettingsDialog({
  auto,
  onAuto,
  cardImages,
  onCardImages,
  standardArt,
  onStandardArt,
  cardNames,
  onCardNames,
  imageStyle,
  onImageStyle,
  keywordIcons,
  onKeywordIcons,
  keywordIconLayouts,
  onKeywordIconLayouts,
  stackSide,
  onStackSide,
  autoYields,
  onStopAutoYield,
  handZoom,
  onHandZoom,
  liftPlayable,
  onLiftPlayable,
  drawnPlace,
  onDrawnPlace,
  cardBackPage,
  tableOptions,
  onTableOption,
  timings,
  onTiming,
  backgroundPage,
  soundPage,
  generalPage,
  onClose,
}: {
  auto: AutoSettings;
  onAuto: (name: keyof AutoSettings, on: boolean) => void;
  cardImages: boolean;
  onCardImages: (on: boolean) => void;
  standardArt: boolean;
  onStandardArt: (on: boolean) => void;
  cardNames: CardNameLanguage;
  onCardNames: (language: CardNameLanguage) => void;
  imageStyle: CardImageStyle;
  onImageStyle: (style: CardImageStyle) => void;
  keywordIcons: KeywordIconStyle;
  onKeywordIcons: (style: KeywordIconStyle) => void;
  /** Direction and starting corner of each style (all three kept, the chosen one edited). */
  keywordIconLayouts: KeywordIconLayouts;
  onKeywordIconLayouts: (layouts: KeywordIconLayouts) => void;
  stackSide: StackSide;
  onStackSide: (side: StackSide) => void;
  /** Abilities Forge passes for in the running game (phase 018); chosen on the stack, taken back here. */
  autoYields: readonly AutoYieldState[];
  onStopAutoYield: (id: number) => void;
  handZoom: number;
  onHandZoom: (percent: number) => void;
  liftPlayable: boolean;
  onLiftPlayable: (on: boolean) => void;
  /** Where drawn cards are shown large on their way into the hand. */
  drawnPlace: DrawnPlace;
  onDrawnPlace: (place: DrawnPlace) => void;
  /** Our card back (phase 045), shown to everybody at the table. */
  cardBackPage: CardBackPageProps;
  /** Log order and pile order (phase 047). */
  tableOptions: TableOptions;
  onTableOption: (name: keyof TableOptions, on: boolean) => void;
  /** Waiting times (phase 063), in ms. */
  timings: Timings;
  onTiming: (name: keyof Timings, ms: number) => void;
  backgroundPage: BackgroundPageProps;
  soundPage: SoundPageProps;
  generalPage: GeneralPageProps;
  onClose: () => void;
}) {
  const t = useT();
  const [page, setPage] = useState(loadSettingsPage);
  const showPage = (next: SettingsPage) => {
    setPage(next);
    saveSettingsPage(next);
  };
  /** The arrow keys change the page, as usual for tabs. */
  const onTabKey = (e: ReactKeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const count = SETTINGS_PAGES.length;
    const next = SETTINGS_PAGES[(SETTINGS_PAGES.indexOf(page) + step + count) % count] ?? page;
    showPage(next);
    document.getElementById(`settings-tab-${next}`)?.focus();
  };
  /** A slider for a waiting time, shown in seconds. */
  const timing = (name: keyof Timings) => (
    <Slider
      label={t(`settings.timing.${name}`)}
      hint={t(`settings.timing.${name}Hint`)}
      value={timings[name]}
      text={t("settings.seconds", { seconds: seconds.format(timings[name] / 1000) })}
      {...TIMING_RANGES[name]}
      onChange={(ms) => onTiming(name, ms)}
    />
  );
  const seconds = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 });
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
        <div className="settings__tabs" role="tablist" aria-label={t("settings.title")} onKeyDown={onTabKey}>
          {SETTINGS_PAGES.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`settings-tab-${name}`}
              aria-selected={page === name}
              aria-controls="settings-page"
              tabIndex={page === name ? 0 : -1}
              className="settings__tab"
              onClick={() => showPage(name)}
            >
              {t(`settings.page.${name}`)}
            </button>
          ))}
        </div>
        <div
          key={page}
          id="settings-page"
          className="settings__page"
          role="tabpanel"
          aria-labelledby={`settings-tab-${page}`}
        >
          {page === "play" && (
            <>
              {(["autoPay", "autoPass", "autoEndMain", "orderTriggers"] as const).map((name) => (
                <Switch
                  key={name}
                  label={t(`settings.${name}`)}
                  hint={t(`settings.${name}Hint`)}
                  on={auto[name]}
                  onChange={(on) => onAuto(name, on)}
                />
              ))}
              {timing("autoPass")}
              {autoYields.length > 0 && (
                <section className="settings__group">
                  <h3 className="modal__subtitle">{t("stack.autoYields")}</h3>
                  <ul className="auto-yields" aria-label={t("stack.autoYields")}>
                    {autoYields.map((y) => (
                      <li key={y.id} className="auto-yields__row">
                        <span className="auto-yields__text">
                          <strong>{t(`stack.answer.${y.answer}`)}:</strong> {y.text}
                        </span>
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
                </section>
              )}
            </>
          )}
          {page === "cards" && (
            <>
              <Switch
                label={t("settings.cardImages")}
                hint={t("settings.cardImagesHint")}
                on={cardImages}
                onChange={onCardImages}
              />
              <Select
                label={t("settings.imageStyle")}
                hint={t("settings.imageStyleHint")}
                value={imageStyle}
                disabled={!cardImages}
                options={[
                  { value: "full", label: t("settings.imageStyle.full") },
                  { value: "art", label: t("settings.imageStyle.art") },
                ]}
                onChange={onImageStyle}
              />
              <Switch
                label={t("settings.standardArt")}
                hint={t("settings.standardArtHint")}
                on={standardArt}
                onChange={onStandardArt}
              />
              <Select
                label={t("settings.cardNames")}
                hint={t("settings.cardNamesHint")}
                value={cardNames}
                options={[
                  { value: "en", label: t("lang.en") },
                  { value: "de", label: t("lang.de") },
                ]}
                onChange={onCardNames}
              />
              <Select
                label={t("settings.keywordIcons")}
                hint={t("settings.keywordIconsHint")}
                value={keywordIcons}
                options={KEYWORD_ICON_STYLES.map((value) => ({ value, label: t(`settings.keywordIcons.${value}`) }))}
                onChange={onKeywordIcons}
              >
                {keywordIcons !== "off" && (
                  <KeywordLayoutPicker
                    layout={keywordIconLayouts[keywordIcons]}
                    onChange={(layout) => onKeywordIconLayouts({ ...keywordIconLayouts, [keywordIcons]: layout })}
                  />
                )}
              </Select>
              <Slider
                label={t("settings.handZoom")}
                hint={t("settings.handZoomHint")}
                value={handZoom}
                text={t("settings.handZoomValue", { percent: handZoom })}
                max={HAND_ZOOM_MAX}
                step={HAND_ZOOM_STEP}
                onChange={onHandZoom}
              />
              <Switch
                label={t("settings.liftPlayable")}
                hint={t("settings.liftPlayableHint")}
                on={liftPlayable}
                onChange={onLiftPlayable}
              />
              <Select
                label={t("settings.drawnCards")}
                hint={t("settings.drawnCardsHint")}
                value={drawnPlace}
                options={DRAWN_PLACES.map((value) => ({ value, label: t(`settings.drawnCards.${value}`) }))}
                onChange={onDrawnPlace}
              />
              {drawnPlace !== "off" && timing("drawn")}
              <Switch
                label={t("settings.showRatings")}
                hint={t("settings.showRatingsHint")}
                on={tableOptions.showRatings}
                onChange={(on) => onTableOption("showRatings", on)}
              />
              {timing("preview")}
            </>
          )}
          {page === "cardback" && <CardBackPage {...cardBackPage} />}
          {page === "background" && <BackgroundPage {...backgroundPage} />}
          {page === "table" && (
            <>
              <Select
                label={t("settings.stackSide")}
                hint={t("settings.stackSideHint")}
                value={stackSide}
                options={[
                  { value: "left", label: t("settings.stackSide.left") },
                  { value: "right", label: t("settings.stackSide.right") },
                ]}
                onChange={onStackSide}
              />
              <Switch
                label={t("settings.graveyardFirst")}
                hint={t("settings.graveyardFirstHint")}
                on={tableOptions.graveyardFirst}
                onChange={(on) => onTableOption("graveyardFirst", on)}
              />
              <Switch
                label={t("settings.logNewestFirst")}
                hint={t("settings.logNewestFirstHint")}
                on={tableOptions.logNewestFirst}
                onChange={(on) => onTableOption("logNewestFirst", on)}
              />
              {timing("notice")}
              <div className="settings__item">
                <button type="button" className="button" onClick={resetPanelPositions}>
                  {t("settings.panelsReset")}
                </button>
                <p className="settings__hint">{t("settings.panelsResetHint")}</p>
              </div>
            </>
          )}
          {page === "sound" && <SoundPage {...soundPage} />}
          {page === "general" && <GeneralPage {...generalPage} />}
        </div>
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
