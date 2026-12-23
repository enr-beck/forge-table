import { useRef, useState } from "react";
import { MOTION_SETTINGS, type MotionSetting } from "../../game/motion.ts";
import { exportSettings, importSettings, resetSettings } from "../../game/settingsTransfer.ts";
import { LOCALES, type Locale, type MessageKey } from "../../i18n/index.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import type { Profile } from "../../profile/useProfile.ts";
import { AppSection } from "./AppSection.tsx";
import { Select, Switch } from "./controls.tsx";
import { ProfileSection } from "./ProfileSection.tsx";

export interface GeneralPageProps {
  locale: Locale;
  onLocale: (locale: Locale) => void;
  motion: MotionSetting;
  onMotion: (motion: MotionSetting) => void;
  /** Seasonal look (phase 082): snow, garland and fireworks by the date. */
  seasonal: boolean;
  onSeasonal: (on: boolean) => void;
  /** The stored settings were replaced (import, reset): read them again. */
  onReload: () => void;
  profile: Profile;
}

/** Settings page "General" (phase 063): language, animations, and all settings as a file or back to the defaults. */
export function GeneralPage({
  locale,
  onLocale,
  motion,
  onMotion,
  seasonal,
  onSeasonal,
  onReload,
  profile,
}: GeneralPageProps) {
  const t = useT();
  const file = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<MessageKey | null>(null);
  const read = async (chosen: File) => {
    const ok = importSettings(await chosen.text());
    if (ok) onReload();
    setResult(ok ? "settings.importDone" : "settings.importFailed");
  };
  return (
    <>
      <Select
        label={t("lang.label")}
        value={locale}
        options={LOCALES.map((value) => ({ value, label: t(`lang.${value}`) }))}
        onChange={onLocale}
      />
      <Select
        label={t("settings.motion")}
        hint={t("settings.motionHint")}
        value={motion}
        options={MOTION_SETTINGS.map((value) => ({ value, label: t(`settings.motion.${value}`) }))}
        onChange={onMotion}
      />
      <Switch label={t("settings.season")} hint={t("settings.seasonHint")} on={seasonal} onChange={onSeasonal} />
      <ProfileSection profile={profile} />
      <AppSection />
      <section className="settings__item">
        <h3 className="modal__subtitle">{t("settings.transfer")}</h3>
        <div className="settings__buttons">
          <button type="button" className="button" onClick={() => download(exportSettings())}>
            {t("settings.export")}
          </button>
          <button type="button" className="button" onClick={() => file.current?.click()}>
            {t("settings.import")}
          </button>
          <input
            ref={file}
            type="file"
            hidden
            accept="application/json,.json"
            aria-label={t("settings.importFile")}
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = ""; // the same file can be chosen again
              if (chosen) void read(chosen);
            }}
          />
        </div>
        <p className="settings__hint">{t("settings.transferHint")}</p>
      </section>
      <section className="settings__item">
        <h3 className="modal__subtitle">{t("settings.reset")}</h3>
        <div className="settings__buttons">
          {confirming ? (
            <>
              <button
                type="button"
                className="button button--danger"
                onClick={() => {
                  resetSettings();
                  onReload();
                  setConfirming(false);
                  setResult("settings.resetDone");
                }}
              >
                {t("settings.resetConfirm")}
              </button>
              <button type="button" className="button" onClick={() => setConfirming(false)}>
                {t("settings.resetCancel")}
              </button>
            </>
          ) : (
            <button type="button" className="button" onClick={() => setConfirming(true)}>
              {t("settings.resetAll")}
            </button>
          )}
        </div>
        <p className="settings__hint">{t("settings.resetHint")}</p>
      </section>
      <p className="settings__wide" role="status">
        {result !== null && t(result)}
      </p>
    </>
  );
}

function download(text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "forge-table-settings.json";
  link.click();
  URL.revokeObjectURL(url);
}
