import { useEffect, useRef, type ReactNode } from "react";
import type { AutoSettings } from "../game/autoSettings.ts";
import type { PanelSide } from "../game/panelSide.ts";
import { LOCALES, type Locale } from "../i18n/index.ts";
import { useT } from "../i18n/I18nContext.tsx";

/** A switch with its explanation below. */
function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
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
  backgrounds,
  onBackgrounds,
  panelSide,
  onPanelSide,
  locale,
  onLocale,
  onClose,
}: {
  auto: AutoSettings;
  onAuto: (name: keyof AutoSettings, on: boolean) => void;
  cardImages: boolean;
  onCardImages: (on: boolean) => void;
  backgrounds: boolean;
  onBackgrounds: (on: boolean) => void;
  panelSide: PanelSide;
  onPanelSide: (side: PanelSide) => void;
  locale: Locale;
  onLocale: (locale: Locale) => void;
  onClose: () => void;
}) {
  const t = useT();
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title" className="modal__title">{t("settings.title")}</h2>
        <Group title={t("settings.groupPlay")}>
          {(["autoPay", "autoPass", "autoEndMain"] as const).map((name) => (
            <Switch
              key={name}
              label={t(`settings.${name}`)}
              hint={t(`settings.${name}Hint`)}
              on={auto[name]}
              onChange={(on) => onAuto(name, on)}
            />
          ))}
        </Group>
        <Group title={t("settings.groupDisplay")}>
          <Switch label={t("settings.cardImages")} hint={t("settings.cardImagesHint")} on={cardImages} onChange={onCardImages} />
          <Switch label={t("settings.backgrounds")} hint={t("settings.backgroundsHint")} on={backgrounds} onChange={onBackgrounds} />
          <label className="lang">
            <span className="lang__label">{t("settings.panelSide")}</span>
            <select value={panelSide} onChange={(e) => onPanelSide(e.target.value === "right" ? "right" : "left")}>
              <option value="left">{t("settings.panelSide.left")}</option>
              <option value="right">{t("settings.panelSide.right")}</option>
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
        <div className="modal__buttons">
          <button ref={closeButton} type="button" className="button button--primary" onClick={onClose}>
            {t("settings.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
