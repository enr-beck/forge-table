import { useT } from "../i18n/I18nContext.tsx";

/** The room is over although no game was ever shown: the gateway could not start it (error start_failed). */
export function StartFailed({ toDraft, onLeave }: { toDraft: boolean; onLeave: () => void }) {
  const t = useT();
  return (
    <div className="lobby">
      <h2>{t("startFailed.heading")}</h2>
      <p role="alert">{t(toDraft ? "startFailed.textDraft" : "startFailed.text")}</p>
      <div className="lobby__buttons">
        <button type="button" className="button button--primary" onClick={onLeave}>
          {t(toDraft ? "gameOver.backToDraft" : "lobby.leave")}
        </button>
      </div>
    </div>
  );
}
