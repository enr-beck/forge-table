import { useEffect, useRef, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { countCards, parseDeckText } from "../../decks/deckText.ts";
import { newDeck, type SavedDeck } from "../../decks/deckStore.ts";
import { legalityBatches, legalityKey } from "../../decks/deckLegality.ts";
import { matchesColors, NO_COLOR_FILTER } from "../../decks/colorFilter.ts";
import { colorSymbols } from "../../decks/precons.ts";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { copyText } from "../../game/clipboard.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { ColorFilter } from "./ColorFilter.tsx";
import { DeckEditor } from "./DeckEditor.tsx";
import { ManaCost } from "../ManaCost.tsx";
import { PreconBrowser } from "./PreconBrowser.tsx";
import { usePrecons } from "./usePrecons.ts";

/**
 * The decks saved in this browser: create, import (text list or sample deck), duplicate, delete,
 * copy as text, and open one in the editor. Storage is done by the caller (onDecks). Each row shows the formats
 * Forge finds the deck legal in, and the list can be filtered by one (phase 024). One of Forge's preconstructed decks
 * can be copied in as a new deck (phase 033). Each row shows Forge's colours of the deck, and the list can be filtered
 * by them (phase 035).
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
  const [preconMissing, setPreconMissing] = useState(false);
  const { needList, fetchText } = usePrecons(editor, connected, onSend);

  // The caller's onSend may be a new function on every render; asking must not restart then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);

  useEffect(() => {
    if (connected && editor.formats === null) send.current({ type: "getDeckFormats" });
  }, [connected, editor.formats]);

  // Ask Forge once per version of each deck; a deck changed in the editor is asked again on the way back.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!connected) {
      asked.current.clear();
      return;
    }
    if (editing !== null) return;
    for (const batch of legalityBatches(decks, editor.legality, asked.current)) {
      for (const d of batch) asked.current.add(d.id);
      send.current({ type: "checkDeckFormats", decks: batch });
    }
  }, [connected, editing, decks, editor.legality]);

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

  const factsOf = (d: SavedDeck) => (connected ? editor.legality[legalityKey(d)] : undefined);
  // Without a connection there is no filter; a deck not answered yet is hidden while filtering.
  const filtering = connected && (filter !== "" || colorFilter.colors !== "");
  const shown = filtering
    ? decks.filter((d) => {
        const facts = factsOf(d);
        return (
          facts !== undefined &&
          (filter === "" || facts.formats.includes(filter)) &&
          matchesColors(facts.colors, colorFilter)
        );
      })
    : decks;

  const create = (deck: SavedDeck) => {
    onDecks((all) => [deck, ...all]);
    setEditing(deck.id);
  };

  return (
    <div className="decks">
      <div className="decks__head">
        <h2>{t("decks.title")}</h2>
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
        <select
          className="input deck-select"
          aria-label={t("decks.fromSample")}
          value=""
          onChange={(e) => {
            const sample = sampleDecks.find((d) => d.id === e.target.value);
            if (sample) create(newDeck(sample.name, sample.text));
          }}
        >
          <option value="">{t("decks.fromSample")}</option>
          {sampleDecks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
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
      {browsing && (
        <PreconBrowser
          precons={editor.precons}
          formats={editor.formats}
          title={t("precons.titleCopy")}
          action={t("precons.copy")}
          onPick={(precon) => {
            setBrowsing(false);
            fetchText(precon.id, (text) => {
              if (text === null) setPreconMissing(true);
              else create(newDeck(precon.name, text));
            });
          }}
          onClose={() => setBrowsing(false)}
        />
      )}
      {importing && (
        <div className="field decks__import">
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
                <div className="decks__item-info">
                  <span className="precons__name">
                    <strong>{d.name || t("decks.unnamed")}</strong>
                    {facts !== undefined &&
                      (facts.colors === "" ? (
                        <span className="muted small">{t("precons.colorless")}</span>
                      ) : (
                        <ManaCost cost={colorSymbols(facts.colors)} />
                      ))}
                  </span>
                  <span className="muted small">
                    {t("decks.counts", { main: countCards(list.main), side: countCards(list.sideboard) })}
                    {legal === undefined && d.format ? ` · ${d.format}` : ""}
                  </span>
                  {legal !== undefined && <LegalFormats legal={legal} target={d.format} />}
                </div>
                <div className="decks__item-actions">
                  <button type="button" className="button button--small" onClick={() => setEditing(d.id)}>
                    {t("decks.edit")}
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => create(newDeck(t("decks.copyName", { name: d.name }), d.text, d.format))}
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

/** The formats Forge finds the deck legal in as chips; the deck's own format (set in the editor) stands out. */
export function LegalFormats({ legal, target }: { legal: readonly string[]; target: string | null }) {
  const t = useT();
  const targetMissing = target !== null && !legal.includes(target);
  if (legal.length === 0 && !targetMissing) {
    return <span className="muted small">{t("decks.legalNowhere")}</span>;
  }
  return (
    <ul className="deck-chips" aria-label={t("decks.legalIn")}>
      {legal.map((f) => (
        <li
          key={f}
          className={f === target ? "deck-chip deck-chip--target" : "deck-chip"}
          title={f === target ? t("decks.targetLegal", { format: f }) : undefined}
        >
          {f}
        </li>
      ))}
      {targetMissing && (
        <li className="deck-chip deck-chip--target-illegal" title={t("decks.notLegal", { format: target })}>
          {t("decks.notLegalShort", { format: target })}
        </li>
      )}
    </ul>
  );
}
