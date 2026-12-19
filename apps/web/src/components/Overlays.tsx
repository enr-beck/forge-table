import { useEffect } from "react";
import type { Notice, SessionLost } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";

/** Result screen; `youName` decides between "you won" and "<name> won". */
export function GameOverDialog({
  winner,
  youName,
  onNewGame,
  backToDraft = false,
}: {
  winner: string | null;
  youName: string | null;
  onNewGame: () => void;
  /** A drafted match: the button leads back to the draft. */
  backToDraft?: boolean;
}) {
  const t = useT();
  const text =
    winner === null
      ? t("gameOver.draw")
      : winner === youName
        ? t("gameOver.youWon")
        : t("gameOver.otherWon", { name: winner });
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="game-over-title">
        <h2 id="game-over-title" className="modal__title">
          {t("gameOver.title")}
        </h2>
        <p className="modal__text">{text}</p>
        <div className="modal__buttons">
          <button type="button" className="button button--primary" autoFocus onClick={onNewGame}>
            {backToDraft ? t("gameOver.backToDraft") : t("gameOver.newGame")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConcedeDialog({ onConfirm, onBack }: { onConfirm: () => void; onBack: () => void }) {
  const t = useT();
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="concede-title">
        <h2 id="concede-title" className="modal__title">
          {t("concede.title")}
        </h2>
        <p className="modal__text">{t("concede.text")}</p>
        <div className="modal__buttons">
          <button type="button" className="button button--danger" onClick={onConfirm}>
            {t("concede.confirm")}
          </button>
          <button type="button" className="button" autoFocus onClick={onBack}>
            {t("concede.back")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The seat could not be kept: token expired, opened in another window, or the room was closed. */
export function SessionLostDialog({ reason, onBack }: { reason: SessionLost; onBack: () => void }) {
  const t = useT();
  return (
    <div className="modal-backdrop">
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="conn-lost-title">
        <h2 id="conn-lost-title" className="modal__title">
          {t("conn.lost.title")}
        </h2>
        <p className="modal__text">{t(`conn.lost.${reason}`)}</p>
        <div className="modal__buttons">
          <button type="button" className="button button--primary" onClick={onBack}>
            {t("conn.lost.back")}
          </button>
        </div>
      </div>
    </div>
  );
}

const AUTO_DISMISS_MS = 8_000;

/** Notices from Forge and gateway errors; info/warning disappear by themselves, errors stay until closed. */
export function Notices({ notices, onDismiss }: { notices: readonly Notice[]; onDismiss: (id: number) => void }) {
  return (
    <div className="notices" aria-live="polite">
      {notices.map((n) => (
        <NoticeItem key={n.id} notice={n} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function NoticeItem({ notice, onDismiss }: { notice: Notice; onDismiss: (id: number) => void }) {
  const t = useT();
  useEffect(() => {
    if (notice.level === "error") return;
    const timer = setTimeout(() => onDismiss(notice.id), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  let title = notice.title;
  let text = notice.text;
  if (notice.code === "protocol_mismatch") {
    title = null;
    text = t("notice.protocolMismatch", { text: notice.text });
  } else if (notice.code !== null) {
    title = t("notice.errorCode", { code: notice.code });
  } else if (text === "" && notice.level === "warning") {
    text = t("notice.incorrectAction");
  }
  return (
    <div className={`notice notice--${notice.level}`} role={notice.level === "error" ? "alert" : "status"}>
      <div className="notice__body">
        {title && <strong className="notice__title">{title}</strong>}
        <span className="notice__text">{text}</span>
      </div>
      <button
        type="button"
        className="notice__close"
        aria-label={t("notice.close")}
        onClick={() => onDismiss(notice.id)}
      >
        ×
      </button>
    </div>
  );
}
