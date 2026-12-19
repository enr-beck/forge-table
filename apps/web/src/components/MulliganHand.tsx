import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import type { Marks } from "../game/marks.ts";
import { handLayout, type HandLayout } from "../game/handLayout.ts";
import { Card } from "./Card.tsx";

/** Space between the cards (px). */
const GAP = 12;
/** Cards never get wider than this (px), even on a very large window. */
const MAX_CARD_WIDTH = 300;

/**
 * Your hand, large, during the mulligan (buttons.mulligan: keep it? which cards go to the bottom?); inside the
 * question box of PromptBar, between Forge's text and its buttons. Fills the room it gets: every card visible, none
 * overlapping (game/handLayout.ts). A click goes to Forge as usual (Serum Powder, a card for the bottom); the
 * cards chosen so far are marked from Forge's selection.
 */
export function MulliganHand({
  cards,
  marks,
  onSelectCard,
}: {
  cards: readonly CardState[];
  marks: Marks;
  onSelectCard: (card: CardState) => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<HandLayout | null>(null);
  const count = cards.length;
  useLayoutEffect(() => {
    const room = ref.current;
    if (!room) return;
    const fit = () => setLayout(handLayout(count, room.clientWidth, room.clientHeight, GAP, MAX_CARD_WIDTH));
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(room);
    return () => observer?.disconnect();
  }, [count]);
  const style =
    layout && layout.cardWidth > 0
      ? ({
          "--mulligan-card-w": `${layout.cardWidth}px`,
          "--mulligan-gap": `${GAP}px`,
          "--mulligan-columns": layout.columns,
        } as CSSProperties)
      : undefined;
  return (
    <div ref={ref} className="mulligan-hand">
      <div className="mulligan-hand__cards" style={style} aria-label={t("mulligan.hand")} role="group">
        {cards.map((card) => (
          <Card key={card.id} card={card} mark={marks.card(card.id)} onClick={onSelectCard} />
        ))}
      </div>
    </div>
  );
}
