import { useState } from "react";
import { copyText } from "../../game/clipboard.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import type { Profile } from "../../profile/useProfile.ts";

/** Settings page "General": the personal code under which the gateway keeps settings and decks (phase 065). */
export function ProfileSection({ profile }: { profile: Profile }) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [copied, setCopied] = useState(false);
  const { code, busy, error } = profile;
  const status = error !== null ? t(`profile.error.${error}`) : busy ? t("profile.busy") : t("profile.saved");
  return (
    <section className="settings__item settings__wide">
      <h3 className="modal__subtitle">{t("profile.title")}</h3>
      {code !== null ? (
        <>
          <div className="settings__buttons">
            <output className="profile__code">{code}</output>
            <button type="button" className="button" onClick={() => void copyText(code).then((ok) => setCopied(ok))}>
              {t(copied ? "profile.copied" : "profile.copy")}
            </button>
            <button type="button" className="button button--ghost" onClick={profile.disconnect}>
              {t("profile.disconnect")}
            </button>
          </div>
          <p className="settings__hint">{t("profile.keep")}</p>
          <p role="status">{status}</p>
        </>
      ) : (
        <>
          <p className="settings__hint profile__intro">{t("profile.intro")}</p>
          <form
            className="settings__buttons profile__form"
            onSubmit={(e) => {
              e.preventDefault();
              void profile.connect(typed);
            }}
          >
            <button type="button" className="button" disabled={busy} onClick={() => void profile.create()}>
              {t("profile.create")}
            </button>
            <label className="field field--inline">
              <span className="field__label">{t("profile.enter")}</span>
              <input
                className="input"
                value={typed}
                placeholder="Name-XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            <button type="submit" className="button" disabled={busy || typed.trim() === ""}>
              {t("profile.load")}
            </button>
          </form>
          <p className="settings__hint">{t("profile.loadHint")}</p>
          <p role="status">{error !== null || busy ? status : ""}</p>
        </>
      )}
    </section>
  );
}
