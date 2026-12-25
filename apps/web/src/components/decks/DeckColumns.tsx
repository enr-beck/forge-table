import { useCardNames } from "../CardNames.tsx";
import { useMemo } from "react";
import type { DraftCard } from "@forge-table/protocol";
import { spellLayout } from "../../decks/deckCards.ts";
import type { DeckGrouping } from "../../decks/deckGrouping.ts";
import { countCards, type DeckEntry, type DeckList, type DeckSection } from "../../decks/deckText.ts";
import { draftCardState } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { useCardsByName } from "./DeckLookup.tsx";
import { MOVES, MOVE_LABELS } from "./deckMoves.ts";

interface DeckColumnsProps {
  readonly list: DeckList;
  readonly known: Readonly<Record<string, DraftCard>>;
  readonly grouping: DeckGrouping;
  readonly onChange: (section: DeckSection, name: string, delta: number) => void;
  readonly onMove: (section: DeckSection, name: string, to: DeckSection) => void;
}

/** Card ids only tell the cards on the page apart; the search results above count from 0. */
const FIRST_CARD_ID: Readonly<Record<DeckSection, number>> = {
  main: 1000,
  sideboard: 2000,
  commander: 3000,
  signature: 4000,
};

/**
 * The deck as cards (phase 070): commander and signature spell, the spells, then lands and sideboard as overlapping
 * columns. The spells lie in columns by Forge's mana value, in rows by card type, in both (types from top to bottom,
 * mana values from left to right) or, without grouping, side by side. Each card once with its number of copies.
 */
export function DeckColumns(props: DeckColumnsProps) {
  const { list, known, grouping } = props;
  const t = useT();
  const names = useMemo(
    () => [...list.commander, ...list.signature, ...list.main, ...list.sideboard].map((e) => e.name),
    [list],
  );
  useCardsByName(names);
  const layout = useMemo(() => spellLayout(list.main, known, grouping.type), [list.main, known, grouping.type]);
  if (names.length === 0) return <p className="muted">{t("decks.columnsEmpty")}</p>;

  const cards = (section: DeckSection, entries: readonly DeckEntry[]) =>
    entries.map((e) => (
      <DeckCard
        key={e.name}
        {...props}
        section={section}
        entry={e}
        id={FIRST_CARD_ID[section] + list[section].findIndex((x) => x.name === e.name)}
      />
    ));
  const column = (section: DeckSection, title: string, entries: readonly DeckEntry[]) =>
    entries.length > 0 && (
      <section className={`deck-columns__column deck-columns__column--${section}`}>
        <h3 className="deck-columns__title">{title}</h3>
        <div className="deck-columns__stack">{cards(section, entries)}</div>
      </section>
    );
  const total = (entries: readonly DeckEntry[]) => ({ n: countCards(entries) });

  return (
    <div className="deck-columns">
      {column("commander", t("decks.commander", total(list.commander)), list.commander)}
      {column("signature", t("decks.signature", total(list.signature)), list.signature)}
      {layout.rows.length > 0 &&
        (grouping.mana ? (
          <div className="deck-spells">
            <div className="deck-spells__row">
              {grouping.type && <span className="deck-spells__type" />}
              {layout.columns.map((c, i) => (
                <h3 key={c} className="deck-columns__title">
                  {t("decks.manaColumn", {
                    value: c.replace("-", "–"),
                    n: countCards(layout.rows.flatMap((row) => row.cells[i] ?? [])),
                  })}
                </h3>
              ))}
            </div>
            {layout.rows.map((row) => (
              <div key={row.group ?? "all"} className="deck-spells__row">
                {row.group && (
                  <h3 className="deck-columns__title deck-spells__type">
                    {t(`deckCards.group.${row.group}`, total(row.entries))}
                  </h3>
                )}
                {row.cells.map((cell, i) => (
                  <div key={layout.columns[i]} className="deck-columns__stack">
                    {cards("main", cell)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="deck-spells deck-spells--flow">
            {layout.rows.map((row) => (
              <section key={row.group ?? "all"}>
                <h3 className="deck-columns__title">
                  {row.group
                    ? t(`deckCards.group.${row.group}`, total(row.entries))
                    : t("decks.spells", total(row.entries))}
                </h3>
                <div className="deck-spells__cards">{cards("main", row.entries)}</div>
              </section>
            ))}
          </div>
        ))}
      {column("main", t("deckCards.group.land", total(layout.lands)), layout.lands)}
      {column("main", t("deckCards.group.other", total(layout.other)), layout.other)}
      {column("sideboard", t("decks.sideboard", total(list.sideboard)), list.sideboard)}
    </div>
  );
}

/**
 * One card of the deck. A click takes one copy out, the buttons on the card under the mouse add, remove or move one;
 * hovering shows the large preview.
 */
function DeckCard({
  list,
  known,
  section,
  entry,
  id,
  onChange,
  onMove,
}: DeckColumnsProps & { readonly section: DeckSection; readonly entry: DeckEntry; readonly id: number }) {
  const t = useT();
  const { name, count } = entry;
  const shownName = useCardNames().of(name);
  const card = known[name.toLowerCase()];
  // The signature spell is only offered once the deck has a commander, as in the list.
  const moves = MOVES[section].filter((to) => to !== "signature" || list.commander.length > 0);
  return (
    <div className="deck-columns__card">
      {card ? (
        <Card card={draftCardState(card, id)} printed compact onClick={() => onChange(section, name, -1)} />
      ) : (
        <div className="card card--compact deck-cards__placeholder">{shownName}</div>
      )}
      <span className="deck-columns__count">{t("draft.copies", { n: count })}</span>
      <span className="deck-columns__actions">
        <button
          type="button"
          className="button button--small"
          aria-label={t("decks.removeOne", { name: shownName })}
          onClick={() => onChange(section, name, -1)}
        >
          −
        </button>
        <button
          type="button"
          className="button button--small"
          aria-label={t("decks.addOne", { name: shownName })}
          onClick={() => onChange(section, name, 1)}
        >
          +
        </button>
        {moves.map((to) => (
          <button
            key={to}
            type="button"
            className="button button--small"
            aria-label={t(MOVE_LABELS[to].label, { name: shownName })}
            title={t(MOVE_LABELS[to].short)}
            onClick={() => onMove(section, name, to)}
          >
            {MOVE_LABELS[to].mark}
          </button>
        ))}
      </span>
    </div>
  );
}
