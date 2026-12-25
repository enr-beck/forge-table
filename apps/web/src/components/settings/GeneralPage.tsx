import { useRef, useState } from "react";
import { MOTION_SETTINGS } from "../../game/motion.ts";
import { exportSettings, importSettings, resetSettings } from "../../game/settingsTransfer.ts";
import { LOCALES, type MessageKey } from "../../i18n/index.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import type { Profile } from "../../profile/useProfile.ts";
import { AppSection } from "./AppSection.tsx";
import { Select, Switch } from "./controls.tsx";
import { ProfileSection } from "./ProfileSection.tsx";
import { useSettings } from "./useSettings.tsx";

/** Settings page "General" (phase 063): language, animations, and all settings as a file or back to the defaults. */
export function GeneralPage({ profile }: { profile: Profile }) {
  const t = useT();
  const { settings, change, reload } = useSettings();
  const file = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<MessageKey | null>(null);
  const read = async (chosen: File) => {
    const ok = importSettings(await chosen.text());
    if (ok) reload();
    setResult(ok ? "settings.importDone" : "settings.importFailed");
  };
  return (
    <>
      <Select
        label={t("lang.label")}
        value={settings.locale}
        options={LOCALES.map((value) => ({ value, label: t(`lang.${value}`) }))}
        onChange={(locale) => change("locale", locale)}
      />
      <Select
        label={t("settings.motion")}
        hint={t("settings.motionHint")}
        value={settings.motion}
        options={MOTION_SETTINGS.map((value) => ({ value, label: t(`settings.motion.${value}`) }))}
        onChange={(motion) => change("motion", motion)}
      />
      <Switch
        label={t("settings.season")}
        hint={t("settings.seasonHint")}
        on={settings.seasonal}
        onChange={(on) => change("seasonal", on)}
      />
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
                  reload();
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
