import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import type { Marks } from "../game/marks.ts";
import { Card } from "./Card.tsx";

/**
 * Cards Forge lets you choose from that lie nowhere on the table, e.g. the top cards of your library
 * (selection.shownCards). In the middle of the table; what to do and the buttons are in the prompt box as usual.
 */
export function ShownCards({
  cards,
  marks,
  onSelectCard,
}: {
  cards: readonly CardState[];
  marks: Marks;
  onSelectCard: (card: CardState) => void;
}) {
  const t = useT();
  if (cards.length === 0) return null;
  return (
    <section className="shown-cards" aria-label={t("shownCards.heading")}>
      <h2 className="shown-cards__heading">{t("shownCards.heading")}</h2>
      <div className="shown-cards__list">
        {cards.map((card) => (
          <Card key={card.id} card={card} mark={marks.card(card.id)} onClick={onSelectCard} />
        ))}
      </div>
    </section>
  );
}
