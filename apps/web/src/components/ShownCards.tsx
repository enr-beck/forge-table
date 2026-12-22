import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import type { Marks } from "../game/marks.ts";
import { Card } from "./Card.tsx";

/**
 * Cards Forge lets you choose from that lie nowhere on the table, e.g. the top cards of your library
 * (selection.shownCards). In the middle of the table; what to do and the buttons are in the prompt box as usual.
 * The same place shows cards Forge only reveals to you (an opponent's hand card for Peek, a land an opponent
 * searched for): those are not in selection.cardIds, so there is nothing to choose and nothing to click.
 */
export function ShownCards({
  cards,
  selectable,
  marks,
  onSelectCard,
}: {
  cards: readonly CardState[];
  /** selection.cardIds: what the prompt accepts. */
  selectable: readonly number[];
  marks: Marks;
  onSelectCard: (card: CardState) => void;
}) {
  const t = useT();
  if (cards.length === 0) return null;
  const choosing = cards.some((card) => selectable.includes(card.id));
  const heading = t(choosing ? "shownCards.heading" : "shownCards.revealed");
  return (
    <section className="shown-cards" aria-label={heading}>
      <h2 className="shown-cards__heading">{heading}</h2>
      <div className="shown-cards__list">
        {cards.map((card) => (
          <Card
            key={card.id}
            card={card}
            mark={marks.card(card.id)}
            {...(selectable.includes(card.id) ? { onClick: onSelectCard } : {})}
          />
        ))}
      </div>
    </section>
  );
}
