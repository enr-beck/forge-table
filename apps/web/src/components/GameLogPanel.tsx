import { useEffect, useMemo, useRef, useState } from "react";
import type { GameState, LogEntry } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { useCardImages } from "./CardImages.tsx";
import { useCardNames } from "./CardNames.tsx";
import { cardImageUrl } from "../game/cardImages.ts";
import { findCard, logText, visibleNames } from "../game/gameLog.ts";
import { copyText } from "../game/clipboard.ts";
import { useDraggablePanel } from "./useDraggablePanel.ts";

/** Closer to the newest end than this (px) counts as reading the newest lines: new lines scroll into view. */
const STICK_PX = 24;
/** How long the copy button says whether copying worked (ms). */
const COPIED_MS = 2000;

/**
 * Forge's game log of the current game (phase 036), newest line at the top or, with the setting off, at the bottom
 * (phase 047). Hovering a line about a card
 * shows that card large, as on the table. Shown and hidden with the "Game log" button in the header.
 */
export function GameLogPanel({
  entries,
  game,
  newestFirst = true,
  onClose,
}: {
  entries: readonly LogEntry[];
  game: GameState;
  /** Setting "Game log: newest entries at the top". */
  newestFirst?: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const images = useCardImages();
  const names = useCardNames();
  // Names of the cards on the table as one string: it stays equal while they do, so the lines are not redone.
  const visible = names.german ? visibleNames(game).join("\n") : "";
  const lines = useMemo(() => {
    const known = new Set(visible.split("\n"));
    return entries.map((entry) => logText(names.inLog(entry.text, known)));
  }, [entries, names, visible]);
  const list = useRef<HTMLOListElement>(null);
  /** Whether the reader is at the newest lines; scrolled up, the list stays where it is. */
  const atEnd = useRef(true);
  const [copied, setCopied] = useState<"copied" | "failed" | null>(null);
  const panel = useDraggablePanel("log");

  useEffect(() => {
    if (copied === null) return;
    const timer = window.setTimeout(() => setCopied(null), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    const el = list.current;
    if (el && atEnd.current) el.scrollTop = newestFirst ? 0 : el.scrollHeight;
  }, [entries, newestFirst]);
  // The log only grows (a reset replaces it), so the position in it is a stable key in either order.
  const ordered = entries.map((entry, i) => ({ entry, i }));
  if (newestFirst) ordered.reverse();
  // The lines as shown, in the order shown: for pasting into a bug report or a chat.
  const copy = () => {
    void copyText(ordered.map(({ i }) => lines[i]).join("\n")).then((ok) => setCopied(ok ? "copied" : "failed"));
  };

  return (
    <section className="game-log" aria-label={t("log.heading")} {...panel.panelProps}>
      <header className="game-log__header panel-handle" title={t("panel.moveHint")} {...panel.handleProps}>
        <h2 className="game-log__heading">{t("log.heading")}</h2>
        {entries.length > 0 && (
          <button type="button" className="game-log__copy" onClick={copy}>
            {copied === null ? t("log.copy") : t(copied === "copied" ? "log.copied" : "log.copyFailed")}
          </button>
        )}
        <button type="button" className="game-log__close" onClick={onClose} aria-label={t("log.close")}>
          ×
        </button>
      </header>
      {entries.length === 0 ? (
        <p className="game-log__empty">{t("log.empty")}</p>
      ) : (
        <ol
          className="game-log__list"
          ref={list}
          onScroll={(e) => {
            const el = e.currentTarget;
            atEnd.current = newestFirst
              ? el.scrollTop < STICK_PX
              : el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
          }}
        >
          {ordered.map(({ entry, i }) => {
            const card = findCard(game, entry.cardId);
            const url = card && images.enabled ? cardImageUrl(card, images.standardArt) : null;
            return (
              <li
                key={i}
                className={`game-log__entry game-log__entry--${entry.kind}${card ? " game-log__entry--card" : ""}`}
                onMouseEnter={card ? (e) => images.preview({ url, card }, e.clientX) : undefined}
                onMouseLeave={card ? () => images.preview(null) : undefined}
              >
                {lines[i]}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
