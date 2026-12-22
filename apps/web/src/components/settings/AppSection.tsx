import { useT } from "../../i18n/I18nContext.tsx";
import { installApp, useAppInstall } from "../../net/appInstall.ts";

/** Settings page "General": forge-table in a window of its own, on computers only. */
export function AppSection() {
  const t = useT();
  const state = useAppInstall();
  if (state === "hidden") return null;
  return (
    <section className="settings__item">
      <h3 className="modal__subtitle">{t("settings.app")}</h3>
      {state === "button" && (
        <div className="settings__buttons">
          <button type="button" className="button" onClick={installApp}>
            {t("settings.appInstall")}
          </button>
        </div>
      )}
      <p className="settings__hint">{t(state === "button" ? "settings.appHint" : "settings.appBrowserHint")}</p>
    </section>
  );
}
