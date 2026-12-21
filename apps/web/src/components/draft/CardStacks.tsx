import type { DraftCard } from "@forge-table/protocol";
import { draftCardState, stackCopies } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { RatingBadge } from "./DraftRatings.tsx";

/**
 * Cards of a draft pool, small, each name once with a "×3" badge for its copies.
 * indices: the cards to show (pool indices in display order). onClick gets the index of one copy.
 */
export function CardStacks({
  pool,
  indices,
  onClick,
}: {
  pool: readonly DraftCard[];
  indices: readonly number[];
  onClick?: (index: number) => void;
}) {
  const t = useT();
  return (
    <div className="draft__cards draft__cards--small">
      {stackCopies(pool, indices).map((copies) => {
        const index = copies[0];
        const card = index === undefined ? undefined : pool[index];
        if (index === undefined || !card) return null;
        return (
          <div key={card.name} className="card-stack">
            <Card
              card={draftCardState(card, index)}
              printed
              compact
              {...(onClick && { onClick: () => onClick(index) })}
            />
            <RatingBadge card={card} />
            {copies.length > 1 && <span className="card-stack__count">{t("draft.copies", { n: copies.length })}</span>}
          </div>
        );
      })}
    </div>
  );
}
