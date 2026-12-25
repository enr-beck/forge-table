import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { AutoYieldState } from "@forge-table/protocol";
import { HAND_ZOOM_MAX, HAND_ZOOM_STEP } from "../game/handZoom.ts";
import { loadSettingsPage, saveSettingsPage, SETTINGS_PAGES, type SettingsPage } from "../game/settingsPages.ts";
import { KEYWORD_ICON_STYLES, type KeywordIconLayout } from "../game/keywordIcons.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { CardBackPage } from "./settings/CardBackPage.tsx";
import type { TableOptions } from "../game/tableOptions.ts";
import { DRAWN_PLACES } from "../game/drawnCards.ts";
import { TIMING_RANGES, type Timings } from "../game/timings.ts";
import { BackgroundPage } from "./settings/BackgroundPage.tsx";
import { Select, Slider, Switch } from "./settings/controls.tsx";
import { GeneralPage } from "./settings/GeneralPage.tsx";
import { SoundPage, type SoundPageProps } from "./settings/SoundPage.tsx";
import { Modal } from "./dialogs/Modal.tsx";
import { useSettings } from "./settings/useSettings.tsx";
import type { BackgroundLook } from "../game/backgrounds.ts";
import type { Profile } from "../profile/useProfile.ts";
import { resetPanelPositions } from "../game/panelPosition.ts";

/** All settings in one popup, a tab per page. Every change counts at once; Escape, the button or a click beside it closes. */
export function SettingsDialog({
  look,
  owner,
  autoYields,
  onStopAutoYield,
  onSound,
  profile,
  onClose,
}: {
  /** What the background setting draws now, see BackgroundPage. */
  look: BackgroundLook;
  /** Deck colours and name of the player, for the pictures. */
  owner: { colors: string; name: string | null };
  /** Abilities Forge passes for in the running game (phase 018); chosen on the stack, taken back here. */
  autoYields: readonly AutoYieldState[];
  onStopAutoYield: (id: number) => void;
  /** Changes the sound settings and plays the sample with them. */
  onSound: SoundPageProps["onSound"];
  profile: Profile;
  onClose: () => void;
}) {
  const t = useT();
  const { settings, change } = useSettings();
  const { auto, cardImages, keywordIcons, keywordIconLayouts, drawnPlace, tableOptions, timings } = settings;
  const changeTableOption = (name: keyof TableOptions, on: boolean) =>
    change("tableOptions", { ...tableOptions, [name]: on });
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
      onChange={(ms) => change("timings", { ...timings, [name]: ms })}
    />
  );
  const seconds = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 });

  return (
    <Modal className="settings" title={t("settings.title")} closeLabel={t("settings.close")} onClose={onClose}>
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
                onChange={(on) => change("auto", { ...auto, [name]: on })}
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
              onChange={(on) => change("cardImages", on)}
            />
            <Select
              label={t("settings.imageStyle")}
              hint={t("settings.imageStyleHint")}
              value={settings.imageStyle}
              disabled={!cardImages}
              options={[
                { value: "full", label: t("settings.imageStyle.full") },
                { value: "art", label: t("settings.imageStyle.art") },
              ]}
              onChange={(style) => change("imageStyle", style)}
            />
            <Switch
              label={t("settings.standardArt")}
              hint={t("settings.standardArtHint")}
              on={settings.standardArt}
              onChange={(on) => change("standardArt", on)}
            />
            <Select
              label={t("settings.cardNames")}
              hint={t("settings.cardNamesHint")}
              value={settings.cardNames ?? settings.locale}
              options={[
                { value: "en", label: t("lang.en") },
                { value: "de", label: t("lang.de") },
              ]}
              onChange={(language) => change("cardNames", language)}
            />
            <Select
              label={t("settings.keywordIcons")}
              hint={t("settings.keywordIconsHint")}
              value={keywordIcons}
              options={KEYWORD_ICON_STYLES.map((value) => ({ value, label: t(`settings.keywordIcons.${value}`) }))}
              onChange={(style) => change("keywordIcons", style)}
            >
              {keywordIcons !== "off" && (
                <KeywordLayoutPicker
                  layout={keywordIconLayouts[keywordIcons]}
                  onChange={(layout) => change("keywordIconLayouts", { ...keywordIconLayouts, [keywordIcons]: layout })}
                />
              )}
            </Select>
            <Slider
              label={t("settings.handZoom")}
              hint={t("settings.handZoomHint")}
              value={settings.handZoom}
              text={t("settings.handZoomValue", { percent: settings.handZoom })}
              max={HAND_ZOOM_MAX}
              step={HAND_ZOOM_STEP}
              onChange={(percent) => change("handZoom", percent)}
            />
            <Switch
              label={t("settings.liftPlayable")}
              hint={t("settings.liftPlayableHint")}
              on={settings.liftPlayable}
              onChange={(on) => change("liftPlayable", on)}
            />
            <Select
              label={t("settings.drawnCards")}
              hint={t("settings.drawnCardsHint")}
              value={drawnPlace}
              options={DRAWN_PLACES.map((value) => ({ value, label: t(`settings.drawnCards.${value}`) }))}
              onChange={(place) => change("drawnPlace", place)}
            />
            {drawnPlace !== "off" && timing("drawn")}
            <Switch
              label={t("settings.showRatings")}
              hint={t("settings.showRatingsHint")}
              on={tableOptions.showRatings}
              onChange={(on) => changeTableOption("showRatings", on)}
            />
            {timing("preview")}
          </>
        )}
        {page === "cardback" && <CardBackPage owner={owner} />}
        {page === "background" && <BackgroundPage look={look} owner={owner} />}
        {page === "table" && (
          <>
            <Select
              label={t("settings.stackSide")}
              hint={t("settings.stackSideHint")}
              value={settings.stackSide}
              options={[
                { value: "left", label: t("settings.stackSide.left") },
                { value: "right", label: t("settings.stackSide.right") },
              ]}
              onChange={(side) => change("stackSide", side)}
            />
            <Switch
              label={t("settings.graveyardFirst")}
              hint={t("settings.graveyardFirstHint")}
              on={tableOptions.graveyardFirst}
              onChange={(on) => changeTableOption("graveyardFirst", on)}
            />
            <Switch
              label={t("settings.logNewestFirst")}
              hint={t("settings.logNewestFirstHint")}
              on={tableOptions.logNewestFirst}
              onChange={(on) => changeTableOption("logNewestFirst", on)}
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
        {page === "sound" && <SoundPage onSound={onSound} />}
        {page === "general" && <GeneralPage profile={profile} />}
      </div>
    </Modal>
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
