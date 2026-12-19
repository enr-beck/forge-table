import { useEffect, useRef } from "react";
import type { GameState, LogEntry } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { useCardImages } from "./CardImages.tsx";
import { cardImageUrl } from "../game/cardImages.ts";
import { findCard, logText } from "../game/gameLog.ts";

/** Closer to the bottom than this (px) counts as reading the newest lines: new lines scroll into view. */
const STICK_PX = 24;

/**
 * Forge's game log of the current game (phase 036), newest line at the bottom. Hovering a line about a card
 * shows that card large, as on the table. Shown and hidden with the "Game log" button in the header.
 */
export function GameLogPanel({
  entries,
  game,
  onClose,
}: {
  entries: readonly LogEntry[];
  game: GameState;
  onClose: () => void;
}) {
  const t = useT();
  const images = useCardImages();
  const list = useRef<HTMLOListElement>(null);
  /** Whether the reader is at the newest lines; scrolled up, the list stays where it is. */
  const atEnd = useRef(true);

  useEffect(() => {
    const el = list.current;
    if (el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [entries]);

  return (
    <section className="game-log" aria-label={t("log.heading")}>
      <header className="game-log__header">
        <h2 className="game-log__heading">{t("log.heading")}</h2>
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
            atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
          }}
        >
          {entries.map((entry, i) => {
            const card = findCard(game, entry.cardId);
            const url = card && images.enabled ? cardImageUrl(card, images.standardArt) : null;
            return (
              <li
                // The log only grows (a reset replaces it), so the position is a stable key.
                key={i}
                className={`game-log__entry game-log__entry--${entry.kind}${card ? " game-log__entry--card" : ""}`}
                onMouseEnter={card ? (e) => images.preview({ url, card }, e.clientX) : undefined}
                onMouseLeave={card ? () => images.preview(null) : undefined}
              >
                {logText(entry.text)}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
