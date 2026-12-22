import { useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import type { CardState } from "@forge-table/protocol";
import { insertionGap, indexAfterMove } from "../game/handDrop.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { CardBack } from "./CardBack.tsx";

/** Space between two cards while there is enough room (px). */
const GAP = 6;

/**
 * Your hand at the bottom edge: cards overlap as much as needed to fit. The card under the pointer gets
 * `zoom` percent larger and its neighbours move aside (app.css), so each of them stays reachable.
 * A hand card dragged over the hand opens a gap between the two cards where it would land.
 */
export function Hand({
  cards,
  zoom,
  dragging,
  lift = false,
  draggedId = null,
  onMove,
  children,
}: {
  cards: readonly CardState[];
  zoom: number;
  /** Setting "Lift playable hand cards": cards marked usable (card--mark-actionable) stick out further (app.css). */
  lift?: boolean;
  /** A hand card is being dragged: nothing is enlarged, it would cover the places to drop it on. */
  dragging: boolean;
  /** The hand card being dragged; dropped in the hand, onMove gets its new position. */
  draggedId?: number | null;
  onMove?: ((index: number) => void) | undefined;
  children: (card: CardState) => ReactNode;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [gap, setGap] = useState<number | null>(null);
  const from = cards.findIndex((c) => c.id === draggedId);
  // A drag can end without a dragleave (Escape), and the hand can change during one.
  if (from < 0 && gap !== null) setGap(null);
  const to = gap === null || from < 0 ? null : indexAfterMove(from, gap);
  const opened = to === null || to === from ? null : gap;
  useLayoutEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>(".card").forEach((card, i) => {
      if (opened === null) card.style.removeProperty("--drop-side");
      else card.style.setProperty("--drop-side", i < opened ? "-1" : "1");
    });
  }, [opened, cards]);
  const gapAt = (e: DragEvent<HTMLElement>) =>
    insertionGap(
      [...e.currentTarget.querySelectorAll(".card")].map((card) => card.getBoundingClientRect()),
      e.clientX,
    );
  const dropZone = from >= 0 &&
    onMove && {
      onDragOver: (e: DragEvent<HTMLElement>) => {
        e.preventDefault(); // allows the drop
        e.dataTransfer.dropEffect = "move";
        setGap(gapAt(e));
      },
      onDragLeave: (e: DragEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setGap(null);
      },
      onDrop: (e: DragEvent<HTMLElement>) => {
        e.preventDefault();
        onMove(indexAfterMove(from, gapAt(e)));
        setGap(null);
      },
    };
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
      {...dropZone}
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
