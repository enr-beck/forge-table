import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { CardBack } from "./CardBack.tsx";

/** Space between two cards while there is enough room (px). */
const GAP = 6;

/**
 * Your hand at the bottom edge: cards overlap as much as needed to fit. The card under the pointer gets
 * `zoom` percent larger and its neighbours move aside (app.css), so each of them stays reachable.
 */
export function Hand({
  cards,
  zoom,
  dragging,
  lift = false,
  children,
}: {
  cards: readonly CardState[];
  zoom: number;
  /** Setting "Lift playable hand cards": cards marked usable (card--mark-actionable) stick out further (app.css). */
  lift?: boolean;
  /** A hand card is being dragged: nothing is enlarged, it would cover the places to drop it on. */
  dragging: boolean;
  children: (card: CardState) => ReactNode;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const hand = ref.current;
    if (!hand) return;
    // Position in the hand, for the stacking order beside the enlarged card (app.css).
    hand.querySelectorAll<HTMLElement>(".card").forEach((card, i) => card.style.setProperty("--hand-index", String(i)));
    const fit = () => {
      const first = hand.querySelector<HTMLElement>(".card");
      if (!first || hand.clientWidth === 0 || cards.length < 2) return;
      // Room for the enlarged card, so that the outer cards are not pushed out of the window.
      const growth = (first.offsetWidth * zoom) / 100;
      const step = (hand.clientWidth - growth - first.offsetWidth - GAP) / (cards.length - 1);
      hand.style.setProperty("--hand-shift", `${Math.min(GAP, step - first.offsetWidth)}px`);
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(hand);
    return () => observer?.disconnect();
  }, [cards, zoom]);
  return (
    <div
      ref={ref}
      className={`hand ${dragging ? "hand--dragging" : ""} ${lift ? "hand--lift" : ""}`}
      style={{ "--hand-zoom": zoom / 100 } as CSSProperties}
      aria-label={t("player.hand")}
    >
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
  ownerId,
  children,
}: {
  cards: readonly CardState[];
  size: number;
  /** Whose hand: its card backs show this player's design (phase 045). */
  ownerId: number;
  children: (card: CardState) => ReactNode;
}) {
  const t = useT();
  return (
    <div className="hand hand--others" aria-label={t("player.hand")}>
      {cards.map(children)}
      {Array.from({ length: Math.max(0, size - cards.length) }, (_, i) => (
        <div key={`back-${i}`} className="card card--back" aria-hidden="true">
          <CardBack ownerId={ownerId} />
        </div>
      ))}
    </div>
  );
}
