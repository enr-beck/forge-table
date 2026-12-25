import { useEffect } from "react";
import type { MatchInfo } from "@forge-table/protocol";
import type { BoardSize, Notice, SessionLost } from "../game/reducer.ts";
import { useCardNames } from "./CardNames.tsx";
import { useT } from "../i18n/I18nContext.tsx";
import { logText } from "../game/gameLog.ts";
import { ManaText } from "./ManaCost.tsx";

/**
 * Result screen; `youName` decides between "you won" and "<name> won". In a match of several games
 * (phase 012) it shows the score and, until the match is decided, *Next game* and *Leave match*.
 */
export function GameOverDialog({
  winner,
  youName,
  onNewGame,
  backToDraft = false,
  match = null,
  roomFinished = false,
  nextGameSent = false,
  onNextGame,
  note = null,
  onRetry,
  watching = false,
  boardLimit = null,
}: {
  winner: string | null;
  youName: string | null;
  onNewGame: () => void;
  /** A drafted match: the button leads back to the draft. */
  backToDraft?: boolean;
  match?: MatchInfo | null;
  /** The room is over (e.g. the opponent left the match), even if the match score is not decided. */
  roomFinished?: boolean;
  nextGameSent?: boolean;
  onNextGame?: () => void;
  /** One more sentence below the result (the tutorial, phase 080). */
  note?: string | null;
  /** A puzzle (phase 053): start the same puzzle again. */
  onRetry?: () => void;
  /** A spectator (phase 051): no next game of their own; they keep watching or leave (onNewGame). */
  watching?: boolean;
  /** The game ended because this board got too large for the gateway. */
  boardLimit?: BoardSize | null;
}) {
  const t = useT();
  const text =
    winner === null
      ? t("gameOver.draw")
      : winner === youName
        ? t("gameOver.youWon")
        : t("gameOver.otherWon", { name: winner });
  const matchRunning = match !== null && !match.over && !roomFinished;
  let matchText: string | null = null;
  if (match?.over) {
    matchText =
      match.winner === null
        ? null
        : match.winner === youName
          ? t("gameOver.youWonMatch")
          : t("gameOver.otherWonMatch", { name: match.winner });
  } else if (match !== null && roomFinished) {
    matchText = t("gameOver.matchEnded");
  }
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="game-over-title">
        <h2 id="game-over-title" className="modal__title">
          {match ? t("gameOver.gameOfMatch", { n: match.game, bestOf: match.bestOf }) : t("gameOver.title")}
        </h2>
        <p className="modal__text">{text}</p>
        {note && <p className="modal__text">{note}</p>}
        {boardLimit && (
          <p className="modal__text">
            {t(boardLimit.kind === "counters" ? "gameOver.counterLimit" : "gameOver.boardLimit", {
              name: boardLimit.playerName,
              limit: boardLimit.limit,
            })}
          </p>
        )}
        {match && (
          <p className="modal__text game-over__score" aria-label={t("gameOver.scoreLabel")}>
            {match.scores.map((s) => `${s.name}: ${s.wins}`).join(" · ")}
          </p>
        )}
        {matchText && <p className="modal__text">{matchText}</p>}
        {matchRunning && nextGameSent && (
          <p className="muted" role="status">
            {t("gameOver.waitingForNextGame")}
          </p>
        )}
        {watching && matchRunning && (
          <p className="muted" role="status">
            {t("gameOver.waitingForNextGame")}
          </p>
        )}
        <div className="modal__buttons">
          {watching ? (
            <button type="button" className="button" onClick={onNewGame}>
              {t("watch.leave")}
            </button>
          ) : matchRunning ? (
            <>
              <button
                type="button"
                className="button button--primary"
                autoFocus
                disabled={nextGameSent}
                onClick={onNextGame}
              >
                {t("gameOver.nextGame")}
              </button>
              <button type="button" className="button" onClick={onNewGame}>
                {t("gameOver.leaveMatch")}
              </button>
            </>
          ) : (
            <>
              {onRetry && (
                <button type="button" className="button" onClick={onRetry}>
                  {t("puzzle.retry")}
                </button>
              )}
              <button type="button" className="button button--primary" autoFocus onClick={onNewGame}>
                {backToDraft ? t("gameOver.backToDraft") : t("gameOver.newGame")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Another player offers a draw (phase 048): accept or decline. Forge ends the game once everybody has accepted. */
export function DrawOfferDialog({ offerer, onAnswer }: { offerer: string; onAnswer: (accept: boolean) => void }) {
  const t = useT();
  return (
    <div className="modal-backdrop">
      <div className="modal modal--confirm" role="dialog" aria-modal="true" aria-labelledby="draw-offer-title">
        <h2 id="draw-offer-title" className="modal__title">
          {t("draw.title")}
        </h2>
        <p className="modal__text">{t("draw.text", { name: offerer })}</p>
        <div className="modal__buttons">
          <button type="button" className="button button--primary" onClick={() => onAnswer(true)}>
            {t("draw.accept")}
          </button>
          <button type="button" className="button" autoFocus onClick={() => onAnswer(false)}>
            {t("draw.decline")}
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
      <div className="modal modal--confirm" role="dialog" aria-modal="true" aria-labelledby="concede-title">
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
  const names = useCardNames();
  const t = useT();
  useEffect(() => {
    // The board warning stays too: missing it, a draw a turn later would come out of nowhere.
    if (notice.level === "error" || notice.code === "board_large") return;
    const timer = setTimeout(() => onDismiss(notice.id), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  let title = notice.title;
  let text = notice.text;
  if (notice.code === "protocol_mismatch") {
    title = null;
    text = t("notice.protocolMismatch", { text: notice.text });
  } else if (notice.code === "tip_taken") {
    text = t("tip.taken", { name: notice.text });
  } else if (notice.code === "draw_declined") {
    text = t("draw.declined");
  } else if (notice.code === "board_large" && notice.board) {
    text = t("notice.boardLarge", {
      name: notice.board.playerName,
      limit: notice.board.limit,
    });
  } else if (notice.code !== null) {
    title = t("notice.errorCode", { code: notice.code });
  } else if (text === "" && notice.level === "warning") {
    text = t("notice.incorrectAction");
  }
  // Forge's own messages ("Culling Ritual (122)" / "AI picked {B}{B}"): without its card ids, mana as symbols.
  const fromForge = notice.source === "forge" && notice.code === null && text === notice.text;
  if (fromForge && title) title = logText(names.inText(title));
  return (
    <div className={`notice notice--${notice.level}`} role={notice.level === "error" ? "alert" : "status"}>
      <div className="notice__body">
        {title && <strong className="notice__title">{title}</strong>}
        <span className="notice__text">{fromForge ? <ManaText text={logText(names.inText(text))} /> : text}</span>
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
