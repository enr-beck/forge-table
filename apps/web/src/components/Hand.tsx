import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { CardBack } from "./Card.tsx";

/** Space between two cards while there is enough room (px). */
const GAP = 6;

/** Your hand at the bottom edge: cards overlap as much as needed to fit. */
export function Hand({ cards, children }: { cards: readonly CardState[]; children: (card: CardState) => ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const hand = ref.current;
    if (!hand) return;
    const fit = () => {
      const first = hand.querySelector<HTMLElement>(".card");
      if (!first || hand.clientWidth === 0 || cards.length < 2) return;
      const step = (hand.clientWidth - first.offsetWidth - GAP) / (cards.length - 1);
      hand.style.setProperty("--hand-shift", `${Math.min(GAP, step - first.offsetWidth)}px`);
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(hand);
    return () => observer?.disconnect();
  }, [cards]);
  return (
    <div ref={ref} className="hand" aria-label={t("player.hand")}>
      {cards.map(children)}
    </div>
  );
}

/**
 * An opponent's hand at the top edge: the cards Forge lets you see, then one card back for each other card
 * (only their number is known here). Not clickable: the gateway cannot resolve others' hand cards.
 */
export function OpponentHand({
  cards,
  size,
  children,
}: {
  cards: readonly CardState[];
  size: number;
  children: (card: CardState) => ReactNode;
}) {
  const t = useT();
  return (
    <div className="hand hand--others" aria-label={t("player.hand")}>
      {cards.map(children)}
      {Array.from({ length: Math.max(0, size - cards.length) }, (_, i) => (
        <div key={`back-${i}`} className="card card--back" aria-hidden="true">
          <CardBack />
        </div>
      ))}
    </div>
  );
}
