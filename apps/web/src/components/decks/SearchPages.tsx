import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import type { DraftCard } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";

/** One wheel turn moves one page; further turns within this time are part of the same gesture. */
export const WHEEL_LOCK_MS = 450;

/**
 * The deck editor's search results as pages side by side (owner): each page holds what fits into the search half,
 * scrolling sideways (wheel, touchpad, swipe, the arrows below) moves from page to page. While Forge has more
 * matches an empty page follows the last one; reaching it asks for its cards (`onNeedMore`), so only what is looked
 * at is sent. So does a page in view that got room for more cards (smaller cards, larger window). Forge counts all matches (`total`), so the pager names the number of pages and of cards before they are
 * all loaded.
 */
export function SearchPages({
  box,
  cards,
  more,
  total,
  searchId,
  perPage,
  loadPerPage,
  columns,
  fitted,
  loading,
  note,
  onNeedMore,
  renderCard,
}: {
  /** The box the page size was measured in (DeckEditor); the pages fill it. */
  box: RefObject<HTMLDivElement | null>;
  cards: readonly DraftCard[];
  more: boolean;
  /** How many cards match in all, also those not loaded yet. */
  total: number;
  /** A new search starts again at the first page. */
  searchId: number;
  perPage: number;
  /** The page size missing cards are loaded for: perPage once it rests (DeckEditor), so a dragged slider asks once. */
  loadPerPage: number;
  columns: number;
  /** The search half has a height of its own: the wheel turns pages instead of scrolling the window. */
  fitted: boolean;
  loading: boolean;
  /** Says what the cards are, beside the page numbers: a line of its own would cut off the cards on low windows. */
  note?: ReactNode;
  onNeedMore: () => void;
  renderCard: (card: DraftCard, index: number) => ReactNode;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  // The page in view, for the search it belongs to: a new search starts at the first page.
  const [at, setAt] = useState({ searchId, page: 0 });
  const page = at.searchId === searchId ? at.page : 0;
  const setPage = (p: number) => setAt({ searchId, page: p });
  const pages: DraftCard[][] = [];
  for (let i = 0; i < cards.length; i += perPage) pages.push(cards.slice(i, i + perPage));
  // The empty page after the last one while Forge has more: reaching it loads its cards.
  const count = pages.length + (more ? 1 : 0);
  const shown = Math.min(page, Math.max(0, count - 1));
  // Pages turn one at a time (the next is loaded on the way), but the pager names how many there will be.
  const pageTotal = Math.max(count, Math.ceil(total / Math.max(1, perPage)));
  // The cards of the page in view, counted from 1 (owner: "1–20 of 5432").
  const matches = Math.max(total, cards.length);
  const first = Math.min(shown * perPage + 1, matches);
  const last = Math.min((shown + 1) * perPage, matches);

  useEffect(() => {
    const el = scroller.current;
    if (el && typeof el.scrollTo === "function") el.scrollTo({ left: 0 });
  }, [searchId]);

  // The page in view is not full while Forge has more: an empty page reached, or the pages got larger (smaller cards,
  // larger window) after its cards came.
  const pageUnfilled = cards.length < (shown + 1) * Math.min(perPage, loadPerPage);
  useEffect(() => {
    if (more && !loading && pageUnfilled) onNeedMore();
  }, [more, loading, pageUnfilled, onNeedMore]);

  const go = (to: number) => {
    const next = Math.max(0, Math.min(count - 1, to));
    setPage(next);
    const el = scroller.current;
    // Not every browser engine (nor the tests' DOM) scrolls elements by script.
    if (el && typeof el.scrollTo === "function") el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  const hasCards = cards.length > 0;
  // An up-and-down wheel turns pages: a native listener, as React's wheel events cannot keep the window still.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !fitted) return;
    let lockedUntil = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // sideways already scrolls by itself
      e.preventDefault();
      const now = performance.now();
      if (now < lockedUntil) return;
      lockedUntil = now + WHEEL_LOCK_MS;
      const current = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
      goRef.current(current + (e.deltaY > 0 ? 1 : -1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [fitted, hasCards]);

  const grid = { "--columns": columns } as CSSProperties;
  return (
    <>
      {/* Always the same box, even without results: DeckEditor measures it. */}
      <div className="deck-editor__results" ref={box}>
        {hasCards && (
          <div
            className="deck-editor__pages"
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget;
              const at = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
              if (at !== page) setPage(at);
            }}
          >
            {pages.map((cardsOfPage, p) => (
              <div
                key={p}
                className="deck-editor__page"
                style={grid}
                role="group"
                aria-label={t("decks.page", { n: p + 1 })}
              >
                {cardsOfPage.map((card, i) => renderCard(card, p * perPage + i))}
              </div>
            ))}
            {more && (
              <div className="deck-editor__page deck-editor__page--loading" aria-busy="true">
                <span className="muted">{t("decks.loadingPage")}</span>
              </div>
            )}
          </div>
        )}
      </div>
      {hasCards && (
        <div className="deck-editor__pager" role="group" aria-label={t("decks.pages")}>
          {note}
          {count > 1 && (
            <button
              type="button"
              className="button button--small"
              aria-label={t("decks.previousPage")}
              disabled={shown === 0}
              onClick={() => go(shown - 1)}
            >
              ‹
            </button>
          )}
          <span className="muted small">
            {count > 1 && t("decks.pageOf", { n: shown + 1, total: pageTotal })}
            {count > 1 && " · "}
            {t("decks.matches", { first, last, count: matches })}
          </span>
          {count > 1 && (
            <button
              type="button"
              className="button button--small"
              aria-label={t("decks.nextPage")}
              disabled={shown >= count - 1}
              onClick={() => go(shown + 1)}
            >
              ›
            </button>
          )}
        </div>
      )}
    </>
  );
}
