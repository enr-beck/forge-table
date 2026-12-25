import { useCardNames } from "../CardNames.tsx";
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type RefObject,
} from "react";
import type { ClientMessage, DraftCard, SuggestFor, SuggestedFor } from "@forge-table/protocol";
import type { DeckEditorState, DeckFacts } from "../../game/reducer.ts";
import { draftCardState } from "../../game/draft.ts";
import { NO_FILTERS, countFilters, parseSearch, setFilters, type ColorMode } from "../../decks/searchFilters.ts";
import {
  changeCount,
  countCards,
  deckToText,
  moveOne,
  parseDeckText,
  type DeckEntry,
  type DeckSection,
} from "../../decks/deckText.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { useCardImages } from "../CardImages.tsx";
import { loadDeckGrouping, saveDeckGrouping, type DeckGrouping } from "../../decks/deckGrouping.ts";
import { DeckColumns } from "./DeckColumns.tsx";
import { SearchPages } from "./SearchPages.tsx";
import {
  CARD_GAP_REM,
  CARD_HEIGHT_REM,
  CARD_SCALE_MAX,
  CARD_SCALE_MIN,
  CARD_SCALE_STEP,
  CARD_WIDTH_REM,
  clampCardScale,
  clampSplit,
  columnsFor,
  FITTED_LAYOUT,
  loadDeckCardScale,
  loadDeckEditorSplit,
  loadDeckFiltersOpen,
  nextPart,
  pageSize,
  rowsFor,
  saveDeckCardScale,
  saveDeckEditorSplit,
  saveDeckFiltersOpen,
} from "../../decks/deckEditorView.ts";
import { MOVES, MOVE_LABELS } from "./deckMoves.ts";
import { SearchFilters } from "./SearchFilters.tsx";
import { SearchHelp } from "./SearchHelp.tsx";
import { DeckAnalysisView } from "./DeckAnalysisView.tsx";
import { DeckTextFacts } from "./DeckTextFacts.tsx";
import { ManaCost } from "../ManaCost.tsx";

/** Wait this long after the last key press before asking Forge (search) or checking the deck. */
export const SEARCH_DELAY_MS = 300;
export const CHECK_DELAY_MS = 500;
/** The card size is kept, and the cards it has room for loaded, this long after the slider last moved. */
export const CARD_SCALE_SAVE_MS = 400;
/** The gateway cuts longer searches (CardSearch.MAX_QUERY_LENGTH). */
const QUERY_MAX_LENGTH = 500;
/** Notes share the browser's storage with all decks, so they have a limit. */
export const NOTES_MAX_LENGTH = 4000;

type View = "cards" | "list" | "text" | "analysis";

/**
 * Edits one saved deck: name, format, notes (phase 044), cards. Cards come from Forge's card search (images with the
 * text fallback, large preview on hover), and every change is checked by Forge for the chosen
 * format. Changes are saved at once through onChange. Search results fill the upper half, the deck the lower half
 * (phase 070): as cards in columns by mana value, as a list or as text. The line between the halves can be dragged,
 * the cards in any size between small and twice as large (a slider); search results come as pages side by side, each what fits into the search half,
 * and a page's cards are asked for when it is scrolled to.
 */
export function DeckEditor({
  deck,
  editor,
  connected,
  onChange,
  onSend,
  onBack,
}: {
  deck: SavedDeck;
  editor: DeckEditorState;
  connected: boolean;
  /** The changed deck; the caller sets updatedAt. */
  onChange: (deck: SavedDeck) => void;
  onSend: (message: ClientMessage) => void;
  onBack: () => void;
}) {
  const t = useT();
  const id = useId();
  const names = useCardNames();
  const [view, setView] = useState<View>("cards");
  const [facts, setFacts] = useState<DeckFacts>();
  const [grouping, setGrouping] = useState(loadDeckGrouping);
  const toggleGrouping = (by: keyof DeckGrouping) => {
    const next = { ...grouping, [by]: !grouping[by] };
    setGrouping(next);
    saveDeckGrouping(next);
  };
  const [cardScale, setCardScale] = useState(loadDeckCardScale);
  // Kept once the slider rests: every step would also go to the personal profile.
  useEffect(() => {
    const timer = setTimeout(() => saveDeckCardScale(cardScale), CARD_SCALE_SAVE_MS);
    return () => clearTimeout(timer);
  }, [cardScale]);
  const [split, setSplit] = useState(loadDeckEditorSplit);
  const body = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const grid = useResultGrid(results, cardScale);
  const perPage = pageSize(grid.columns, grid.rows, grid.fitted);
  // The page size cards are loaded for: once the slider or the window rests, so dragging asks Forge once, not per step.
  const loadPerPage = useSettled(perPage, CARD_SCALE_SAVE_MS);
  // Read when a search starts; a later change of the size does not start it again.
  const perPageNow = useRef(perPage);
  useEffect(() => {
    perPageNow.current = perPage;
  }, [perPage]);
  const [query, setQuery] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(loadDeckFiltersOpen);
  const [colorMode, setColorMode] = useState<ColorMode>("any");
  const filterCount = countFilters(parseSearch(query).filters);
  const [legalOnly, setLegalOnly] = useState(true);
  // Ids of the last search and check sent: older answers are ignored.
  const nextId = useRef(0);
  const [searchId, setSearchId] = useState(-1);
  const [checkId, setCheckId] = useState(-1);
  const [suggest, setSuggest] = useState(false);
  // The deck as the shown search asked with it: its next pages must ask with the same one.
  const [suggestFor, setSuggestFor] = useState<SuggestFor | null>(null);

  const list = useMemo(() => parseDeckText(deck.text), [deck.text]);
  const update = (change: Partial<Pick<SavedDeck, "name" | "text" | "format" | "notes">>) =>
    onChange({ ...deck, ...change });
  const setList = (next: typeof list) => update({ text: deckToText(next) });

  // The caller's onSend may be a new function on every render; searching and checking must not restart then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);

  useEffect(() => {
    if (connected && editor.formats === null) send.current({ type: "getDeckFormats" });
  }, [connected, editor.formats]);

  const searchFormat = legalOnly ? deck.format : null;
  // With a format the first cards legal in it show at once; without one, every card would match.
  // Suggestions (phase 079) need no text either: the cards often played with the deck's commander.
  const commanders = list.commander.map((e) => e.name).join("\n");
  const suggesting = suggest && commanders !== "";
  const searching = query.trim().length >= 2 || searchFormat !== null || suggesting;
  // Read when a search starts, so that adding a suggested card does not start it again and move the others.
  const inDeck = useRef<readonly string[]>([]);
  useEffect(() => {
    inDeck.current = [...list.main, ...list.sideboard, ...list.signature].map((e) => e.name);
  }, [list]);
  useEffect(() => {
    if (!connected || !searching) return;
    const timer = setTimeout(() => {
      nextId.current += 1;
      setSearchId(nextId.current);
      const deckNow = suggesting ? { commanders: commanders.split("\n"), inDeck: inDeck.current } : null;
      setSuggestFor(deckNow);
      send.current({
        type: "searchCards",
        searchId: nextId.current,
        query: query.trim(),
        colors: "",
        format: searchFormat,
        offset: 0,
        limit: nextPart(0, perPageNow.current),
        suggestFor: deckNow,
        germanNames: names.german,
      });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connected, searching, query, searchFormat, suggesting, commanders, names.german]);

  useEffect(() => {
    if (!connected) return;
    const timer = setTimeout(() => {
      nextId.current += 1;
      setCheckId(nextId.current);
      send.current({ type: "checkDeck", checkId: nextId.current, deck: deck.text, format: deck.format });
    }, CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connected, deck.text, deck.format]);

  const search = searching && editor.search?.searchId === searchId ? editor.search : null;
  // New results replace the card under a resting mouse without a mouseleave: its preview must not stay open.
  const { preview } = useCardImages();
  useEffect(() => preview(null), [preview, editor.search]);
  const check = editor.check?.checkId === checkId ? editor.check : null;
  // The next page of the same search: asked for once, until its cards are there.
  const [asked, setAsked] = useState({ searchId: -1, from: -1 });
  const shownCount = search?.cards.length ?? 0;
  const loadingMore = search !== null && asked.searchId === searchId && asked.from === shownCount;
  const needMore = useCallback(() => {
    if (!connected) return;
    setAsked({ searchId, from: shownCount });
    send.current({
      type: "searchCards",
      searchId,
      query: query.trim(),
      colors: "",
      format: searchFormat,
      offset: shownCount,
      limit: nextPart(shownCount, loadPerPage),
      suggestFor,
      germanNames: names.german,
    });
  }, [connected, searchId, shownCount, query, searchFormat, loadPerPage, suggestFor, names.german]);
  const dragSplit = (e: PointerEvent<HTMLDivElement>) => {
    const box = body.current?.getBoundingClientRect();
    if (!box || box.height <= 0) return;
    const share = clampSplit((e.clientY - box.top) / box.height);
    setSplit(share);
    return share;
  };

  // Suggestions added meanwhile stay where they are, marked.
  const deckNames = new Set([...list.main, ...list.sideboard, ...list.signature].map((e) => e.name));
  const add = (name: string, section: DeckSection) => setList(changeCount(list, section, name, 1));

  return (
    <div className="deck-editor">
      <div className="deck-editor__top">
        <div className="deck-editor__head">
          <button type="button" className="button" onClick={onBack}>
            {t("decks.back")}
          </button>
          <label className="field field--inline">
            <span className="field__label">{t("decks.name")}</span>
            <input
              className="input"
              value={deck.name}
              maxLength={60}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label className="field field--inline">
            <span className="field__label">{t("decks.format")}</span>
            <select
              className="input"
              value={deck.format ?? ""}
              onChange={(e) => update({ format: e.target.value === "" ? null : e.target.value })}
            >
              <option value="">{t("decks.formatNone")}</option>
              {(editor.formats ?? []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
              {deck.format !== null && editor.formats !== null && !editor.formats.includes(deck.format) && (
                <option value={deck.format}>{deck.format}</option>
              )}
            </select>
          </label>
        </div>

        <DeckStatus
          deck={deck}
          check={check}
          mainCount={countCards(list.main)}
          sideCount={countCards(list.sideboard)}
        />
        <DeckTextFacts
          scope={`editor:${deck.id}`}
          text={deck.text}
          target={deck.format}
          editor={editor}
          connected={connected}
          onSend={onSend}
          onFacts={setFacts}
        />

        <details className="deck-editor__notes">
          <summary>{t("decks.notes")}</summary>
          <textarea
            className="input"
            rows={3}
            aria-label={t("decks.notes")}
            maxLength={NOTES_MAX_LENGTH}
            placeholder={t("decks.notesPlaceholder")}
            value={deck.notes ?? ""}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </details>
      </div>

      <div
        className="deck-editor__body"
        ref={body}
        style={
          {
            "--search-share": `${split}fr`,
            "--deck-share": `${1 - split}fr`,
            "--deck-card-scale": cardScale,
          } as CSSProperties
        }
      >
        <section className="deck-editor__search" aria-label={t("decks.search")}>
          <div className="deck-editor__filters">
            <input
              id={`${id}-query`}
              className="input deck-editor__query"
              type="search"
              placeholder={t(names.german ? "decks.searchPlaceholderGerman" : "decks.searchPlaceholder")}
              aria-label={t("decks.search")}
              value={query}
              maxLength={QUERY_MAX_LENGTH}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              className="button search-help__toggle"
              aria-label={t("decks.searchHelp")}
              title={t("decks.searchHelp")}
              aria-expanded={helpOpen}
              aria-controls={`${id}-help`}
              onClick={() => setHelpOpen((open) => !open)}
            >
              ?
            </button>
            <button
              type="button"
              className="button search-filters__toggle"
              aria-expanded={filtersOpen}
              aria-controls={`${id}-filters`}
              onClick={() => {
                setFiltersOpen(!filtersOpen);
                saveDeckFiltersOpen(!filtersOpen);
              }}
            >
              {filterCount > 0 ? t("decks.filtersCount", { n: filterCount }) : t("decks.filters")}{" "}
              <span aria-hidden="true">{filtersOpen ? "▴" : "▾"}</span>
            </button>
            {(filtersOpen || filterCount > 0) && (
              <button
                type="button"
                className="button"
                disabled={filterCount === 0}
                onClick={() => {
                  setQuery(setFilters(query, NO_FILTERS));
                  setColorMode("any");
                }}
              >
                {t("decks.filtersReset")}
              </button>
            )}
            {commanders !== "" && (
              <button
                type="button"
                className="button suggest-toggle"
                aria-pressed={suggest}
                title={t("decks.suggestHint")}
                onClick={() => setSuggest(!suggest)}
              >
                {t("decks.suggest")}
              </button>
            )}
            <label className="field field--inline">
              <input
                type="checkbox"
                checked={legalOnly}
                disabled={deck.format === null}
                onChange={(e) => setLegalOnly(e.target.checked)}
              />
              <span>{t("decks.legalOnly")}</span>
            </label>
            <label className="deck-editor__size" title={t("decks.cardSize")}>
              <span className="muted small">{t("decks.cardSize")}</span>
              <input
                type="range"
                min={CARD_SCALE_MIN}
                max={CARD_SCALE_MAX}
                step={CARD_SCALE_STEP}
                value={cardScale}
                aria-valuetext={`${Math.round(cardScale * 100)} %`}
                onChange={(e) => setCardScale(clampCardScale(Number(e.target.value)))}
              />
            </label>
          </div>
          {filtersOpen && (
            <SearchFilters
              id={`${id}-filters`}
              query={query}
              colorMode={colorMode}
              onQuery={setQuery}
              onColorMode={setColorMode}
            />
          )}
          {helpOpen && (
            <SearchHelp
              id={`${id}-help`}
              onExample={(example) => setQuery((q) => `${q.trim()} ${example}`.trim().slice(0, QUERY_MAX_LENGTH))}
            />
          )}
          {!connected && <p className="muted">{t("start.notConnected")}</p>}
          {suggesting && !search && <p className="muted small">{t("decks.suggestLoading")}</p>}
          {search && search.cards.length === 0 && <p className="muted">{t("decks.noResults")}</p>}
          <SearchPages
            box={results}
            cards={search?.cards ?? []}
            more={search?.more ?? false}
            total={search?.total ?? 0}
            searchId={searchId}
            perPage={perPage}
            loadPerPage={loadPerPage}
            columns={grid.columns}
            fitted={grid.fitted}
            loading={loadingMore}
            note={search?.suggested && <SuggestedNote suggested={search.suggested} />}
            onNeedMore={needMore}
            renderCard={(card, i) => (
              <div key={card.name} className="deck-editor__result">
                <Card card={draftCardState(card, i)} printed compact onClick={() => add(card.name, "main")} />
                {search?.suggested && deckNames.has(card.name) && (
                  <span className="deck-editor__in-deck">{t("decks.inDeck")}</span>
                )}
                <div className="deck-editor__result-actions">
                  <button
                    type="button"
                    className="button button--small"
                    aria-label={t("decks.addMain", { name: names.of(card.name) })}
                    onClick={() => add(card.name, "main")}
                  >
                    {t("decks.plusMain")}
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    aria-label={t("decks.addSideboard", { name: names.of(card.name) })}
                    onClick={() => add(card.name, "sideboard")}
                  >
                    {t("decks.plusSideboard")}
                  </button>
                </div>
              </div>
            )}
          />
        </section>

        <div
          className="deck-editor__splitter"
          role="separator"
          aria-orientation="horizontal"
          aria-label={t("decks.splitter")}
          aria-valuemin={20}
          aria-valuemax={80}
          aria-valuenow={Math.round(split * 100)}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragSplit(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) dragSplit(e);
          }}
          onPointerUp={(e) => {
            const share = dragSplit(e);
            if (share !== undefined) saveDeckEditorSplit(share);
          }}
          onKeyDown={(e) => {
            const step = e.key === "ArrowUp" ? -0.05 : e.key === "ArrowDown" ? 0.05 : 0;
            if (step === 0) return;
            e.preventDefault();
            const share = clampSplit(split + step);
            setSplit(share);
            saveDeckEditorSplit(share);
          }}
        />

        <section className="deck-editor__deck" aria-label={t("decks.cards")}>
          <div className="deck-editor__view">
            <div className="deck-editor__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={view === "cards"}
                className="button button--small"
                onClick={() => setView("cards")}
              >
                {t("decks.viewCards")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "list"}
                className="button button--small"
                onClick={() => setView("list")}
              >
                {t("decks.viewList")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "text"}
                className="button button--small"
                onClick={() => setView("text")}
              >
                {t("decks.viewText")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "analysis"}
                className="button button--small"
                onClick={() => setView("analysis")}
              >
                {t("decks.viewAnalysis")}
              </button>
            </div>
            {view === "cards" && (
              <div className="deck-editor__grouping" role="group" aria-label={t("decks.groupBy")}>
                <span className="muted small">{t("decks.groupBy")}</span>
                {(["type", "mana"] as const).map((by) => (
                  <button
                    key={by}
                    type="button"
                    className="button button--small"
                    aria-pressed={grouping[by]}
                    onClick={() => toggleGrouping(by)}
                  >
                    {t(`decks.groupBy.${by}`)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {view === "cards" ? (
            <DeckColumns
              list={list}
              known={editor.known}
              grouping={grouping}
              onChange={(section, name, delta) => setList(changeCount(list, section, name, delta))}
              onMove={(section, name, to) => setList(moveOne(list, section, name, to))}
            />
          ) : view === "analysis" ? (
            <DeckAnalysisView facts={facts} />
          ) : view === "text" ? (
            <textarea
              className="input deck-input deck-editor__text"
              rows={24}
              aria-label={t("decks.text")}
              value={deck.text}
              onChange={(e) => update({ text: e.target.value })}
            />
          ) : (
            <div className="deck-editor__list">
              {/* Phase 039: a deck with cards here is a Commander deck. */}
              <DeckRows
                title={t("decks.commander", { n: countCards(list.commander) })}
                entries={list.commander}
                known={editor.known}
                section="commander"
                emptyText={t("decks.commanderEmpty")}
                onChange={(name, delta) => setList(changeCount(list, "commander", name, delta))}
                onMove={(name, to) => setList(moveOne(list, "commander", name, to))}
              />
              {/* Phase 043: an Oathbreaker deck's signature spell; shown once the deck has a commander. */}
              {(list.commander.length > 0 || list.signature.length > 0) && (
                <DeckRows
                  title={t("decks.signature", { n: countCards(list.signature) })}
                  entries={list.signature}
                  known={editor.known}
                  section="signature"
                  emptyText={t("decks.signatureEmpty")}
                  onChange={(name, delta) => setList(changeCount(list, "signature", name, delta))}
                  onMove={(name, to) => setList(moveOne(list, "signature", name, to))}
                />
              )}
              <DeckRows
                title={t("decks.main", { n: countCards(list.main) })}
                entries={list.main}
                known={editor.known}
                section="main"
                moves={list.commander.length > 0 ? MOVES.main : MOVES.main.filter((to) => to !== "signature")}
                onChange={(name, delta) => setList(changeCount(list, "main", name, delta))}
                onMove={(name, to) => setList(moveOne(list, "main", name, to))}
              />
              <DeckRows
                title={t("decks.sideboard", { n: countCards(list.sideboard) })}
                entries={list.sideboard}
                known={editor.known}
                section="sideboard"
                onChange={(name, delta) => setList(changeCount(list, "sideboard", name, delta))}
                onMove={(name, to) => setList(moveOne(list, "sideboard", name, to))}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Whom the suggestions are about; without data for the commander they are about the colours. */
function SuggestedNote({ suggested: { commanders, withoutData, sources } }: { suggested: SuggestedFor }) {
  const t = useT();
  const cardNames = useCardNames();
  return (
    <span className="muted small">
      {commanders.length > 0
        ? t("decks.suggestedFor", { names: commanders.map(cardNames.of).join(" + ") })
        : t("decks.suggestedColors", { names: withoutData.map(cardNames.of).join(" + ") })}
      {sources.map((page) => (
        <Fragment key={page}>
          {" · "}
          <a href={page} target="_blank" rel="noreferrer">
            {t("decks.suggestedSource")}
          </a>
        </Fragment>
      ))}
    </span>
  );
}

/** Forge's verdict on the deck: legal for the format, unknown card names, Forge's problem texts. */
/** The value once it has not changed for this long; the first value at once. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * How many search results fit side by side and one above the other in the results box, as the pages lay them out:
 * from the box's size and the card size; follows the window and the line between the halves. fitted = the editor
 * fills the window (FITTED_LAYOUT), so the box has a height of its own. 1 × 1 until measured (tests without layout).
 */
function useResultGrid(
  box: RefObject<HTMLDivElement | null>,
  scale: number,
): { columns: number; rows: number; fitted: boolean } {
  const [grid, setGrid] = useState({ columns: 1, rows: 1, fitted: false });
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const style = getComputedStyle(el);
      const px = (v: string) => parseFloat(v || "0") || 0;
      const width = el.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
      const height = el.clientHeight - px(style.paddingTop) - px(style.paddingBottom);
      const gap = CARD_GAP_REM * rem;
      const next = {
        columns: columnsFor(width, CARD_WIDTH_REM * scale * rem, gap),
        rows: rowsFor(height, CARD_HEIGHT_REM * scale * rem, gap),
        // The tests' DOM has no matchMedia.
        fitted: typeof window.matchMedia === "function" && window.matchMedia(FITTED_LAYOUT).matches,
      };
      setGrid((g) => (g.columns === next.columns && g.rows === next.rows && g.fitted === next.fitted ? g : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [box, scale]);
  return grid;
}

function DeckStatus({
  deck,
  check,
  mainCount,
  sideCount,
}: {
  deck: SavedDeck;
  check: DeckEditorState["check"];
  mainCount: number;
  sideCount: number;
}) {
  const t = useT();
  const counts = t("decks.counts", { main: mainCount, side: sideCount });
  if (!check || check.format !== deck.format) {
    return (
      <p className="deck-status" role="status">
        {counts} · {t("decks.checking")}
      </p>
    );
  }
  const verdict = check.legal
    ? deck.format === null
      ? t("decks.allKnown")
      : t("decks.legal", { format: deck.format })
    : deck.format === null
      ? t("decks.hasProblems")
      : t("decks.notLegal", { format: deck.format });
  return (
    <div className={`deck-status ${check.legal ? "deck-status--ok" : "deck-status--bad"}`} role="status">
      <p className="deck-status__line">
        {counts} · <strong>{verdict}</strong>
      </p>
      {check.unknownCards.length > 0 && (
        <p className="deck-status__line">{t("decks.unknownCards", { names: check.unknownCards.join(", ") })}</p>
      )}
      {check.problems.map((p) => (
        <p key={p} className="deck-status__line deck-status__problem">
          {p}
        </p>
      ))}
    </div>
  );
}

function DeckRows({
  title,
  entries,
  known,
  section,
  emptyText,
  moves = MOVES[section],
  onChange,
  onMove,
}: {
  title: string;
  entries: readonly DeckEntry[];
  known: Readonly<Record<string, DraftCard>>;
  section: DeckSection;
  /** Shown when the section has no cards; default "empty". */
  emptyText?: string;
  /** The move buttons per row; default MOVES[section]. */
  moves?: readonly DeckSection[];
  onChange: (name: string, delta: number) => void;
  onMove: (name: string, to: DeckSection) => void;
}) {
  const t = useT();
  const names = useCardNames();
  return (
    <div className="deck-rows">
      <h3 className="deck-rows__title">{title}</h3>
      {entries.length === 0 && <p className="muted small">{emptyText ?? t("decks.emptySection")}</p>}
      <ul className="deck-rows__list">
        {entries.map((e) => {
          const card = known[e.name.toLowerCase()];
          return (
            <li key={e.name} className="deck-row">
              <span className="deck-row__count">{e.count}</span>
              <span className="deck-row__name">{names.of(e.name)}</span>
              {card && <ManaCost cost={card.manaCost} />}
              <span className="deck-row__actions">
                <button
                  type="button"
                  className="button button--small"
                  aria-label={t("decks.removeOne", { name: names.of(e.name) })}
                  onClick={() => onChange(e.name, -1)}
                >
                  −
                </button>
                <button
                  type="button"
                  className="button button--small"
                  aria-label={t("decks.addOne", { name: names.of(e.name) })}
                  onClick={() => onChange(e.name, 1)}
                >
                  +
                </button>
                {moves.map((to) => (
                  <button
                    key={to}
                    type="button"
                    className="button button--small"
                    aria-label={t(MOVE_LABELS[to].label, { name: names.of(e.name) })}
                    title={t(MOVE_LABELS[to].short)}
                    onClick={() => onMove(e.name, to)}
                  >
                    {MOVE_LABELS[to].mark}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
