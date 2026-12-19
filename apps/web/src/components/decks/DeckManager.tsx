import { useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { countCards, parseDeckText } from "../../decks/deckText.ts";
import { newDeck, type SavedDeck } from "../../decks/deckStore.ts";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { copyText } from "../../game/clipboard.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { DeckEditor } from "./DeckEditor.tsx";

/**
 * The decks saved in this browser: create, import (text list or sample deck), duplicate, delete,
 * copy as text, and open one in the editor. Storage is done by the caller (onDecks).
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
      </div>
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
      {decks.length === 0 ? (
        <p className="muted">{t("decks.none")}</p>
      ) : (
        <ul className="decks__list">
          {decks.map((d) => {
            const list = parseDeckText(d.text);
            return (
              <li key={d.id} className="decks__item">
                <div className="decks__item-info">
                  <strong>{d.name || t("decks.unnamed")}</strong>
                  <span className="muted small">
                    {t("decks.counts", { main: countCards(list.main), side: countCards(list.sideboard) })}
                    {d.format ? ` · ${d.format}` : ""}
                  </span>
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
