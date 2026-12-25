import { useCardNames } from "../CardNames.tsx";
import { useEffect, useMemo, useRef } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { draftCardState } from "../../game/draft.ts";
import { groupEntries, namesToLookUp } from "../../decks/deckCards.ts";
import { countCards, parseDeckText, type DeckEntry } from "../../decks/deckText.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { ModalHead } from "../dialogs/ModalHead.tsx";

/**
 * The cards of one deck in a dialog (phase 041): commander, main deck by card type, sideboard, each card once with
 * its number of copies, as images (or Forge's text) with the usual large preview on hover. The cards come from Forge
 * (lookupCards); names Forge does not know are listed below.
 */
export function DeckCardsDialog({
  title,
  text,
  editor,
  connected,
  onSend,
  onClose,
}: {
  title: string;
  /** The deck's text list; undefined = still on its way, null = the gateway does not know the deck. */
  text: string | null | undefined;
  editor: DeckEditorState;
  connected: boolean;
  onSend: (message: ClientMessage) => void;
  onClose: () => void;
}) {
  const t = useT();
  const deck = useMemo(() => parseDeckText(text ?? ""), [text]);
  const all = useMemo(() => [...deck.commander, ...deck.main, ...deck.sideboard], [deck]);

  // The caller's onSend may be a new function on every render; asking must not repeat then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);
  /** Names asked for while this dialog is open, so an answer still on its way is not asked for again. */
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!connected) return;
    const names = namesToLookUp(all, editor.known, editor.unknown).filter((n) => !asked.current.has(n.toLowerCase()));
    if (names.length === 0) return;
    for (const n of names) asked.current.add(n.toLowerCase());
    send.current({ type: "lookupCards", names });
  }, [all, connected, editor.known, editor.unknown]);

  const unknown = all.filter((e) => editor.unknown[e.name.toLowerCase()] !== undefined);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal deck-cards" role="dialog" aria-modal="true" aria-labelledby="deck-cards-title">
        <ModalHead id="deck-cards-title" title={title} closeLabel={t("deckCards.close")} onClose={onClose} />
        {text === undefined ? (
          <p className="muted">{t("deckCards.loading")}</p>
        ) : text === null ? (
          <p className="modal__error">{t("deckCards.missing")}</p>
        ) : all.length === 0 ? (
          <p className="muted">{t("deckCards.empty")}</p>
        ) : (
          <div className="choose-scroll">
            <p className="muted small">
              {t("decks.counts", { main: countCards(deck.main), side: countCards(deck.sideboard) })}
              {!connected && ` · ${t("deckCards.offline")}`}
            </p>
            {deck.commander.length > 0 && (
              <Section
                title={t("deckCards.commander", { n: countCards(deck.commander) })}
                entries={deck.commander}
                editor={editor}
                offset={0}
              />
            )}
            {groupEntries(deck.main, editor.known).map(({ group, entries }, index) => (
              <Section
                key={group}
                title={t(`deckCards.group.${group}`, { n: countCards(entries) })}
                entries={entries}
                editor={editor}
                offset={1000 * (index + 1)}
              />
            ))}
            {deck.sideboard.length > 0 && (
              <Section
                title={t("deckCards.sideboard", { n: countCards(deck.sideboard) })}
                entries={deck.sideboard}
                editor={editor}
                offset={100000}
              />
            )}
            {unknown.length > 0 && (
              <p className="modal__error">{t("deckCards.unknown", { names: unknown.map((e) => e.name).join(", ") })}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  entries,
  editor,
  offset,
}: {
  title: string;
  entries: readonly DeckEntry[];
  editor: DeckEditorState;
  /** First card id of this section: ids stay unique in the dialog. */
  offset: number;
}) {
  const t = useT();
  const names = useCardNames();
  return (
    <section className="deck-cards__section">
      <h3 className="deck-cards__title">{title}</h3>
      <div className="draft__cards draft__cards--small">
        {entries.map((e, i) => {
          const card = editor.known[e.name.toLowerCase()];
          return (
            <div key={e.name} className="card-stack">
              {card ? (
                <Card card={draftCardState(card, offset + i)} printed compact />
              ) : (
                <div className="card card--compact deck-cards__placeholder">{names.of(e.name)}</div>
              )}
              {e.count > 1 && <span className="card-stack__count">{t("draft.copies", { n: e.count })}</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
