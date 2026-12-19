import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ClientMessage, DraftCard } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { draftCardState } from "../../game/draft.ts";
import { COLOR_LETTERS, toggleColor } from "../../decks/colorFilter.ts";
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
import { DeckTextFacts } from "./DeckTextFacts.tsx";
import { ManaCost } from "../ManaCost.tsx";

/** Wait this long after the last key press before asking Forge (search) or checking the deck. */
export const SEARCH_DELAY_MS = 300;
export const CHECK_DELAY_MS = 500;


type View = "list" | "text";

/**
 * Edits one saved deck: name, format, cards. Cards come from Forge's card search (images with the
 * text fallback, large preview on hover), and every change is checked by Forge for the chosen
 * format. Changes are saved at once through onChange.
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
  const [view, setView] = useState<View>("list");
  const [query, setQuery] = useState("");
  const [colors, setColors] = useState("");
  const [legalOnly, setLegalOnly] = useState(true);
  // Ids of the last search and check sent: older answers are ignored.
  const nextId = useRef(0);
  const [searchId, setSearchId] = useState(-1);
  const [checkId, setCheckId] = useState(-1);

  const list = useMemo(() => parseDeckText(deck.text), [deck.text]);
  const update = (change: Partial<Pick<SavedDeck, "name" | "text" | "format">>) => onChange({ ...deck, ...change });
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
  useEffect(() => {
    if (!connected || (query.trim().length < 2 && colors === "")) return;
    const timer = setTimeout(() => {
      nextId.current += 1;
      setSearchId(nextId.current);
      send.current({
        type: "searchCards",
        searchId: nextId.current,
        query: query.trim(),
        colors,
        format: searchFormat,
      });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connected, query, colors, searchFormat]);

  useEffect(() => {
    if (!connected) return;
    const timer = setTimeout(() => {
      nextId.current += 1;
      setCheckId(nextId.current);
      send.current({ type: "checkDeck", checkId: nextId.current, deck: deck.text, format: deck.format });
    }, CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connected, deck.text, deck.format]);

  const search = editor.search?.searchId === searchId ? editor.search : null;
  const check = editor.check?.checkId === checkId ? editor.check : null;

  const add = (name: string, section: DeckSection) => setList(changeCount(list, section, name, 1));

  return (
    <div className="deck-editor">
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

      <DeckStatus deck={deck} check={check} mainCount={countCards(list.main)} sideCount={countCards(list.sideboard)} />
      <DeckTextFacts
        scope={`editor:${deck.id}`}
        text={deck.text}
        target={deck.format}
        editor={editor}
        connected={connected}
        onSend={onSend}
      />

      <div className="deck-editor__body">
        <section className="deck-editor__search" aria-label={t("decks.search")}>
          <div className="deck-editor__filters">
            <input
              id={`${id}-query`}
              className="input deck-editor__query"
              type="search"
              placeholder={t("decks.searchPlaceholder")}
              aria-label={t("decks.search")}
              value={query}
              maxLength={100}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="deck-editor__colors" role="group" aria-label={t("decks.colors")}>
              {COLOR_LETTERS.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className={`mana-toggle mana-toggle--${letter.toLowerCase()}`}
                  aria-pressed={colors.includes(letter)}
                  title={t(`decks.color.${letter}`)}
                  onClick={() => setColors((c) => toggleColor(c, letter))}
                >
                  {letter}
                </button>
              ))}
            </div>
            <label className="field field--inline">
              <input
                type="checkbox"
                checked={legalOnly}
                disabled={deck.format === null}
                onChange={(e) => setLegalOnly(e.target.checked)}
              />
              <span>{t("decks.legalOnly")}</span>
            </label>
          </div>
          {!connected && <p className="muted">{t("start.notConnected")}</p>}
          {search && search.cards.length === 0 && <p className="muted">{t("decks.noResults")}</p>}
          {search && search.more && <p className="muted small">{t("decks.moreResults")}</p>}
          <div className="deck-editor__results">
            {search?.cards.map((card, i) => (
              <div key={card.name} className="deck-editor__result">
                <Card card={draftCardState(card, i)} printed compact onClick={() => add(card.name, "main")} />
                <div className="deck-editor__result-actions">
                  <button
                    type="button"
                    className="button button--small"
                    aria-label={t("decks.addMain", { name: card.name })}
                    onClick={() => add(card.name, "main")}
                  >
                    {t("decks.plusMain")}
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    aria-label={t("decks.addSideboard", { name: card.name })}
                    onClick={() => add(card.name, "sideboard")}
                  >
                    {t("decks.plusSideboard")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="deck-editor__deck" aria-label={t("decks.cards")}>
          <div className="deck-editor__tabs" role="tablist">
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
          </div>
          {view === "text" ? (
            <textarea
              className="input deck-input deck-editor__text"
              rows={24}
              aria-label={t("decks.text")}
              value={deck.text}
              onChange={(e) => update({ text: e.target.value })}
            />
          ) : (
            <>
              <DeckRows
                title={t("decks.main", { n: countCards(list.main) })}
                entries={list.main}
                known={editor.known}
                section="main"
                onChange={(name, delta) => setList(changeCount(list, "main", name, delta))}
                onMove={(name) => setList(moveOne(list, "main", name))}
              />
              <DeckRows
                title={t("decks.sideboard", { n: countCards(list.sideboard) })}
                entries={list.sideboard}
                known={editor.known}
                section="sideboard"
                onChange={(name, delta) => setList(changeCount(list, "sideboard", name, delta))}
                onMove={(name) => setList(moveOne(list, "sideboard", name))}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/** Forge's verdict on the deck: legal for the format, unknown card names, Forge's problem texts. */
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
  onChange,
  onMove,
}: {
  title: string;
  entries: readonly DeckEntry[];
  known: Readonly<Record<string, DraftCard>>;
  section: DeckSection;
  onChange: (name: string, delta: number) => void;
  onMove: (name: string) => void;
}) {
  const t = useT();
  return (
    <div className="deck-rows">
      <h3 className="deck-rows__title">{title}</h3>
      {entries.length === 0 && <p className="muted small">{t("decks.emptySection")}</p>}
      <ul className="deck-rows__list">
        {entries.map((e) => {
          const card = known[e.name.toLowerCase()];
          return (
            <li key={e.name} className="deck-row">
              <span className="deck-row__count">{e.count}</span>
              <span className="deck-row__name">{e.name}</span>
              {card && <ManaCost cost={card.manaCost} />}
              <span className="deck-row__actions">
                <button
                  type="button"
                  className="button button--small"
                  aria-label={t("decks.removeOne", { name: e.name })}
                  onClick={() => onChange(e.name, -1)}
                >
                  −
                </button>
                <button
                  type="button"
                  className="button button--small"
                  aria-label={t("decks.addOne", { name: e.name })}
                  onClick={() => onChange(e.name, 1)}
                >
                  +
                </button>
                <button
                  type="button"
                  className="button button--small"
                  aria-label={
                    section === "main" ? t("decks.toSideboard", { name: e.name }) : t("decks.toMain", { name: e.name })
                  }
                  title={section === "main" ? t("decks.toSideboardShort") : t("decks.toMainShort")}
                  onClick={() => onMove(e.name)}
                >
                  {section === "main" ? "→SB" : "→MD"}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
