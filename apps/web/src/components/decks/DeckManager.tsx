import { useEffect, useMemo, useRef, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { countCards, parseDeckText } from "../../decks/deckText.ts";
import { newDeck, type SavedDeck } from "../../decks/deckStore.ts";
import { matchesColors, NO_COLOR_FILTER } from "../../decks/colorFilter.ts";
import { copyText } from "../../game/clipboard.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { ColorFilter } from "./ColorFilter.tsx";
import { DeckEditor } from "./DeckEditor.tsx";
import { PreconBrowser } from "./PreconBrowser.tsx";
import { usePrecons } from "./usePrecons.ts";
import { DeckColors, LegalFormats, WhyNotLegal } from "./DeckFacts.tsx";
import { SampleDeckBrowser } from "./SampleDeckBrowser.tsx";
import { useDeckFacts } from "./useDeckFacts.ts";
import { DeckLinkField } from "./DeckLinkField.tsx";
import { DeckArts } from "./DeckArts.tsx";
import { DeckArtDialog } from "./DeckArtDialog.tsx";
import { useCardsByName } from "./DeckLookup.tsx";
import { useCardImages } from "../CardImages.tsx";
import { savedArt, savedArtNames } from "../../decks/deckArt.ts";
import { DeckCommanderLine } from "./Commanders.tsx";
import { DeckNotes } from "./DeckNotes.tsx";
import { DeckCardsDialog } from "./DeckCardsDialog.tsx";
import { DeckRecordLine } from "./DeckRecordLine.tsx";
import { DeckStatsDialog } from "./DeckStatsDialog.tsx";
import { resetDeckStats, useDeckRecords } from "../../decks/deckStats.ts";
import { useDeckViewer } from "./useDeckViewer.ts";
import { FavouriteStar } from "./FavouriteStar.tsx";
import { favouritesFirst, savedKey, useFavourites } from "../../decks/favourites.ts";

/**
 * The decks saved in this browser: create, import (text list or sample deck), duplicate, delete,
 * copy as text, and open one in the editor. Storage is done by the caller (onDecks). Each row shows the formats
 * Forge finds the deck legal in, and the list can be filtered by one (phase 024). One of Forge's preconstructed decks
 * can be copied in as a new deck (phase 033). Each row shows Forge's colours of the deck, and the list can be filtered
 * by them (phase 035). Each row also says why the deck is not legal in the other formats, and the sample decks are
 * picked from a list with their colours and formats (phase 038). Each row shows an artwork: the commander's or one
 * chosen from the deck (phase 086); a click on it chooses another.
 */
export function DeckManager({
  decks,
  editor,
  connected,
  onDecks,
  onSend,
  onClose,
}: {
  decks: readonly SavedDeck[];
  editor: DeckEditorState;
  connected: boolean;
  onDecks: (change: (decks: readonly SavedDeck[]) => readonly SavedDeck[]) => void;
  onSend: (message: ClientMessage) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importText, setImportText] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [colorFilter, setColorFilter] = useState(NO_COLOR_FILTER);
  const [browsing, setBrowsing] = useState(false);
  const [browsingSamples, setBrowsingSamples] = useState(false);
  const [preconMissing, setPreconMissing] = useState(false);
  const { needList, fetchText } = usePrecons(editor, connected, onSend);
  const viewer = useDeckViewer(fetchText);
  const favourites = useFavourites();
  const records = useDeckRecords();
  const [statsOpen, setStatsOpen] = useState(false);

  // The caller's onSend may be a new function on every render; asking must not restart then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);

  useEffect(() => {
    if (connected && editor.formats === null) send.current({ type: "getDeckFormats" });
  }, [connected, editor.formats]);

  // Ask Forge once per version of each deck; a deck changed in the editor is asked again on the way back.
  const factsOf = useDeckFacts(decks, editor, connected, onSend, editing !== null);

  const [choosingArt, setChoosingArt] = useState<string | null>(null);
  const images = useCardImages();
  const artNames = useMemo(() => (images.enabled ? decks.flatMap(savedArtNames) : []), [images.enabled, decks]);
  const cards = useCardsByName(artNames);
  const artDeck = decks.find((d) => d.id === choosingArt);
  /** `updatedAt` stays: another picture is no change of the deck and must not move it to the top. */
  const setArt = (id: string, art: string | null) =>
    onDecks((all) =>
      all.map((d) => {
        if (d.id !== id) return d;
        const { art: _before, ...rest } = d;
        return art === null ? rest : { ...rest, art };
      }),
    );

  const open = decks.find((d) => d.id === editing);
  if (open) {
    return (
      <DeckEditor
        deck={open}
        editor={editor}
        connected={connected}
        onChange={(deck) =>
          onDecks((all) => all.map((d) => (d.id === deck.id ? { ...deck, updatedAt: Date.now() } : d)))
        }
        onSend={onSend}
        onBack={() => setEditing(null)}
      />
    );
  }

  // Without a connection there is no filter; a deck not answered yet is hidden while filtering.
  const filtering = connected && (filter !== "" || colorFilter.colors !== "");
  const filtered = filtering
    ? decks.filter((d) => {
        const facts = factsOf(d);
        return (
          facts !== undefined &&
          (filter === "" || facts.formats.includes(filter)) &&
          matchesColors(facts.colors, colorFilter)
        );
      })
    : decks;
  const shown = favouritesFirst(filtered, (d) => favourites.has(savedKey(d.id)));

  const create = (deck: SavedDeck) => {
    onDecks((all) => [deck, ...all]);
    setEditing(deck.id);
  };

  return (
    <div className="decks">
      <div className="decks__head">
        <h2>{t("decks.title")}</h2>
        <button type="button" className="button" onClick={() => setStatsOpen(true)}>
          {t("deckStats.open")}
        </button>
        <button type="button" className="button" onClick={onClose}>
          {t("decks.close")}
        </button>
      </div>
      <p className="muted">{t("decks.hint")}</p>
      <div className="decks__actions">
        <button type="button" className="button button--primary" onClick={() => create(newDeck(t("decks.newName")))}>
          {t("decks.new")}
        </button>
        <button type="button" className="button" aria-expanded={importing} onClick={() => setImporting((v) => !v)}>
          {t("decks.import")}
        </button>
        <button type="button" className="button" onClick={() => setBrowsingSamples(true)}>
          {t("decks.fromSample")}
        </button>
        <button
          type="button"
          className="button"
          disabled={!connected}
          onClick={() => {
            needList();
            setPreconMissing(false);
            setBrowsing(true);
          }}
        >
          {t("decks.fromPrecon")}
        </button>
      </div>
      {preconMissing && <p className="modal__error">{t("precons.missing")}</p>}
      {statsOpen && (
        <DeckStatsDialog
          decks={decks}
          editor={editor}
          connected={connected}
          onSend={onSend}
          onClose={() => setStatsOpen(false)}
        />
      )}
      {browsing && (
        <PreconBrowser
          precons={editor.precons}
          formats={editor.formats}
          title={t("precons.titleCopy")}
          action={t("precons.copy")}
          onPick={(precon, art) => {
            setBrowsing(false);
            fetchText(precon.id, (text) => {
              if (text === null) setPreconMissing(true);
              else create({ ...newDeck(precon.name, text), ...(art !== undefined && { art }) });
            });
          }}
          onShowCards={viewer.showPrecon}
          onClose={() => setBrowsing(false)}
        />
      )}
      {browsingSamples && (
        <SampleDeckBrowser
          editor={editor}
          connected={connected}
          onSend={onSend}
          onPick={(sample, art) => {
            setBrowsingSamples(false);
            create({ ...newDeck(sample.name, sample.text), ...(art !== undefined && { art }) });
          }}
          onShowCards={(sample) => viewer.showText(sample.name, sample.text)}
          onClose={() => setBrowsingSamples(false)}
        />
      )}
      {viewer.viewing && (
        <DeckCardsDialog
          title={viewer.viewing.title}
          text={viewer.viewing.text}
          editor={editor}
          connected={connected}
          onSend={onSend}
          onClose={viewer.close}
        />
      )}
      {artDeck && (
        <DeckArtDialog
          deck={artDeck}
          shown={savedArt(artDeck, cards)}
          onPick={(name) => {
            setArt(artDeck.id, name);
            setChoosingArt(null);
          }}
          onClose={() => setChoosingArt(null)}
        />
      )}
      {importing && (
        <div className="field decks__import">
          <DeckLinkField
            editor={editor}
            connected={connected}
            onSend={onSend}
            onDeck={(name, text) => {
              create(newDeck(name || t("decks.importedName"), text));
              setImporting(false);
            }}
          />
          <textarea
            className="input deck-input"
            rows={10}
            aria-label={t("decks.importText")}
            placeholder={t("start.deckHint")}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <button
            type="button"
            className="button button--primary"
            disabled={importText.trim() === ""}
            onClick={() => {
              create(newDeck(t("decks.importedName"), importText));
              setImportText("");
              setImporting(false);
            }}
          >
            {t("decks.importSave")}
          </button>
        </div>
      )}
      {decks.length > 0 && (
        <div className="decks__filters">
          <label className="field field--inline decks__filter">
            <span className="field__label">{t("decks.filter")}</span>
            <select
              className="input"
              value={filter}
              disabled={!connected || editor.formats === null}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">{t("decks.filterAll")}</option>
              {(editor.formats ?? []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <ColorFilter value={colorFilter} disabled={!connected} onChange={setColorFilter} />
        </div>
      )}
      {decks.length > 0 && !connected && <p className="muted small">{t("decks.filterOffline")}</p>}
      {decks.length === 0 ? (
        <p className="muted">{t("decks.none")}</p>
      ) : shown.length === 0 ? (
        <p className="muted">
          {colorFilter.colors === "" ? t("decks.noneInFormat", { format: filter }) : t("decks.noneMatch")}
        </p>
      ) : (
        <ul className="decks__list">
          {shown.map((d) => {
            const list = parseDeckText(d.text);
            const facts = factsOf(d);
            const legal = facts?.formats;
            return (
              <li key={d.id} className="decks__item">
                {d.text.trim() !== "" && (
                  <DeckArts names={savedArt(d, cards)} cards={cards} onChoose={() => setChoosingArt(d.id)} />
                )}
                <div className="decks__item-info">
                  <span className="precons__name">
                    <FavouriteStar favourite={savedKey(d.id)} name={d.name || t("decks.unnamed")} />
                    <strong>{d.name || t("decks.unnamed")}</strong>
                    {facts !== undefined && <DeckColors colors={facts.colors} />}
                  </span>
                  <span className="muted small">
                    {t("decks.counts", { main: countCards(list.main), side: countCards(list.sideboard) })}
                    {legal === undefined && d.format ? ` · ${d.format}` : ""}
                  </span>
                  <DeckCommanderLine text={d.text} />
                  {facts !== undefined && (
                    <>
                      <LegalFormats legal={facts.formats} target={d.format} />
                      <WhyNotLegal facts={facts} target={d.format} />
                    </>
                  )}
                  <DeckRecordLine record={records.get(savedKey(d.id))} showNone />
                  <DeckNotes deck={d} />
                </div>
                <div className="decks__item-actions">
                  <button type="button" className="button button--small" onClick={() => setEditing(d.id)}>
                    {t("decks.edit")}
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => viewer.showText(d.name || t("decks.unnamed"), d.text)}
                  >
                    {t("deckCards.show")}
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() =>
                      create({
                        ...newDeck(t("decks.copyName", { name: d.name }), d.text, d.format),
                        ...(d.notes !== undefined && { notes: d.notes }),
                        ...(d.art !== undefined && { art: d.art }),
                      })
                    }
                  >
                    {t("decks.duplicate")}
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => void copyText(d.text).then((ok) => setCopied(ok ? d.id : null))}
                  >
                    {copied === d.id ? t("lobby.copied") : t("decks.copyText")}
                  </button>
                  {confirmDelete === d.id ? (
                    <>
                      <button
                        type="button"
                        className="button button--small button--danger"
                        onClick={() => {
                          onDecks((all) => all.filter((x) => x.id !== d.id));
                          favourites.remove(savedKey(d.id));
                          resetDeckStats(savedKey(d.id));
                          setConfirmDelete(null);
                        }}
                      >
                        {t("decks.deleteConfirm")}
                      </button>
                      <button type="button" className="button button--small" onClick={() => setConfirmDelete(null)}>
                        {t("decks.deleteCancel")}
                      </button>
                    </>
                  ) : (
                    <button type="button" className="button button--small" onClick={() => setConfirmDelete(d.id)}>
                      {t("decks.delete")}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
