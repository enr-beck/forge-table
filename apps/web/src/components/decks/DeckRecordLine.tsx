import { gamesOf, winRate, type DeckRecord, type Tally } from "../../decks/deckStats.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** A deck's wins and losses in one line (phase 071): "Friends 5 : 3 · 63%  AI 12 : 4 · 75%", only what was played. */
export function DeckRecordLine({ record, showNone = false }: { record: DeckRecord | undefined; showNone?: boolean }) {
  const t = useT();
  if (record === undefined) return showNone ? <span className="muted small">{t("deckStats.none")}</span> : null;
  return (
    <span className="deck-record small">
      {gamesOf(record.friends) > 0 && <Part label={t("deckStats.friendsShort")} tally={record.friends} />}
      {gamesOf(record.ai) > 0 && <Part label={t("deckStats.aiShort")} tally={record.ai} />}
    </span>
  );
}

function Part({ label, tally }: { label: string; tally: Tally }) {
  const t = useT();
  const rate = winRate(tally);
  return (
    <span>
      <span className="muted">{label}</span> <Score tally={tally} />
      {rate !== null && <span className="muted"> · {t("deckStats.rate", { n: rate })}</span>}
    </span>
  );
}

/** "2 : 4 (1 drawn)"; the hover text spells out which number is which. */
export function Score({ tally }: { tally: Tally }) {
  const t = useT();
  const { won, lost, drawn } = tally;
  return (
    <strong title={t("deckStats.spoken", { won, lost, drawn })}>
      {t("deckStats.score", { won, lost })}
      {drawn > 0 && ` ${t("deckStats.drawn", { n: drawn })}`}
    </strong>
  );
}
