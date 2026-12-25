import { useEffect, useMemo, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import {
  addTallies,
  gamesOf,
  NO_GAMES,
  resetDeckStats,
  useDeckRecords,
  winRate,
  type Tally,
} from "../../decks/deckStats.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { preconKey, sampleKey, savedKey } from "../../decks/favourites.ts";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { ModalHead } from "../dialogs/ModalHead.tsx";
import { DeckColors } from "./DeckFacts.tsx";
import { Score } from "./DeckRecordLine.tsx";
import { useDeckFacts } from "./useDeckFacts.ts";
import { usePrecons } from "./usePrecons.ts";

interface Named {
  readonly name: string;
  readonly kind: "own" | "sample" | "precon";
  /** Forge's colours; undefined until it has answered. */
  readonly colors: string | undefined;
}

/**
 * Wins and losses of every deck played so far (phase 071), the one played last first, with the sum of all. A deck's
 * games can be forgotten, e.g. after rebuilding it.
 */
export function DeckStatsDialog({
  decks,
  editor,
  connected,
  onSend,
  onClose,
}: {
  decks: readonly SavedDeck[];
  editor: DeckEditorState;
  connected: boolean;
  /** getPrecons (names of Forge's decks) and checkDeckFormats (colours). */
  onSend: (message: ClientMessage) => void;
  onClose: () => void;
}) {
  const t = useT();
  const records = useDeckRecords();
  const [confirming, setConfirming] = useState<string | null>(null);
  const rows = useMemo(() => [...records].sort(([, a], [, b]) => b.last - a.last), [records]);

  const { needList } = usePrecons(editor, connected, onSend);
  const anyPrecon = rows.some(([key]) => key.startsWith("precon:"));
  useEffect(() => {
    if (anyPrecon) needList();
  }, [anyPrecon, needList]);

  // Asked under the ids of My decks and the sample deck list, to share the answers.
  const played = useMemo(
    () => [
      ...decks.filter((d) => records.has(savedKey(d.id))),
      ...sampleDecks
        .filter((d) => records.has(sampleKey(d.id)))
        .map((d) => ({ id: sampleKey(d.id), name: d.name, text: d.text })),
    ],
    [decks, records],
  );
  const factsOf = useDeckFacts(played, editor, connected, onSend);
  const named = (key: string): Named | undefined => {
    const own = decks.find((d) => savedKey(d.id) === key);
    if (own) return { name: own.name || t("decks.unnamed"), kind: "own", colors: factsOf(own)?.colors };
    const sample = played.find((d) => d.id === key);
    if (sample) return { name: sample.name, kind: "sample", colors: factsOf(sample)?.colors };
    const precon = editor.precons?.find((p) => preconKey(p.id) === key);
    return precon && { name: precon.name, kind: "precon", colors: precon.colors };
  };
  const sum = (tallies: readonly Tally[]) => tallies.reduce(addTallies, NO_GAMES);
  const date = new Intl.DateTimeFormat(t.locale, { day: "numeric", month: "numeric", year: "2-digit" });

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="deck-stats-title">
        <ModalHead
          id="deck-stats-title"
          title={t("deckStats.title")}
          closeLabel={t("deckStats.close")}
          onClose={onClose}
        />
        <p className="muted small">{t("deckStats.hint")}</p>
        {rows.length === 0 ? (
          <p className="muted">{t("deckStats.none")}</p>
        ) : (
          <table className="deck-stats">
            <thead>
              <tr className="muted small">
                <th scope="col">{t("deckStats.deck")}</th>
                <th scope="col">{t("deckStats.friends")}</th>
                <th scope="col">{t("deckStats.ai")}</th>
                <th scope="col">{t("deckStats.last")}</th>
                <td />
              </tr>
            </thead>
            <tbody>
              {rows.map(([key, record]) => {
                const deck = named(key);
                return (
                  <tr key={key}>
                    <th scope="row">
                      <span className="precons__name">
                        <strong>{deck?.name ?? t("deckStats.unknown")}</strong>
                        {deck?.colors !== undefined && <DeckColors colors={deck.colors} />}
                      </span>
                      {deck && <span className="muted small">{t(`deckStats.${deck.kind}`)}</span>}
                    </th>
                    <TallyCell tally={record.friends} />
                    <TallyCell tally={record.ai} />
                    <td className="muted small">{date.format(record.last)}</td>
                    <td>
                      {confirming === key ? (
                        <span className="decks__item-actions">
                          <button
                            type="button"
                            className="button button--small button--danger"
                            onClick={() => {
                              resetDeckStats(key);
                              setConfirming(null);
                            }}
                          >
                            {t("deckStats.resetConfirm")}
                          </button>
                          <button type="button" className="button button--small" onClick={() => setConfirming(null)}>
                            {t("deckStats.resetCancel")}
                          </button>
                        </span>
                      ) : (
                        <button type="button" className="button button--small" onClick={() => setConfirming(key)}>
                          {t("deckStats.reset")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{t("deckStats.all")}</th>
                <TallyCell tally={sum(rows.map(([, r]) => r.friends))} />
                <TallyCell tally={sum(rows.map(([, r]) => r.ai))} />
                <td />
                <td />
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  );
}

/** Score, share of wins and a bar in proportion; a dash if there was no such game. */
function TallyCell({ tally }: { tally: Tally }) {
  const t = useT();
  if (gamesOf(tally) === 0) return <td className="muted">–</td>;
  const rate = winRate(tally);
  return (
    <td>
      <span className="deck-stats__numbers">
        <Score tally={tally} />
        {rate !== null && <span className="muted small">{t("deckStats.rate", { n: rate })}</span>}
      </span>
      <span className="deck-stats__bar" aria-hidden="true">
        {(["won", "drawn", "lost"] as const).map(
          (r) => tally[r] > 0 && <span key={r} className={`deck-stats__${r}`} style={{ flexGrow: tally[r] }} />,
        )}
      </span>
    </td>
  );
}
