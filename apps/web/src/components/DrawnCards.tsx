import { useEffect, useEffectEvent, useRef, type CSSProperties } from "react";
import type { CardState } from "@forge-table/protocol";
import { DRAW_IN_MS, DRAW_OUT_MS, DRAW_STAGGER_MS } from "../game/drawnCards.ts";
import { CardBack } from "./CardBack.tsx";
import { CardPicture } from "./CardPicture.tsx";
import { animate, moveTo } from "./flight.ts";

/**
 * Cards you just drew: they fly from your library to the middle (or the edge) of the table and turn over, stay there
 * large for a moment, and fly on to their place in your hand. Display only, clicks go through to the table; the
 * hand card itself is already there, invisible until this one lands (Card `arriving`).
 */
export function DrawnCards({
  cards,
  place,
  time,
  table,
  onLanded,
}: {
  cards: readonly CardState[];
  place: "center" | "edge";
  /** How long they stay large (ms, Timings.drawn). */
  time: number;
  table: HTMLElement | null;
  onLanded: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const each = (visit: (card: HTMLElement, index: number) => void) =>
    ref.current?.querySelectorAll<HTMLElement>(".drawn-card").forEach(visit);
  const landed = useEffectEvent(onLanded);
  const flyIn = useEffectEvent(() => {
    const library = table?.querySelector(".player-area--you .zone-pile--library");
    each((card, i) => {
      const timing = {
        duration: DRAW_IN_MS,
        delay: i * DRAW_STAGGER_MS,
        easing: "ease-out",
        fill: "backwards",
      } as const;
      if (library) animate(card, [{ transform: moveTo(card, library) }, { transform: "none" }], timing);
      const turn = card.querySelector(".drawn-card__turn");
      if (turn) animate(turn, [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0deg)" }], timing);
    });
  });
  const flyOut = useEffectEvent(() => {
    each((card) => {
      const target = table?.querySelector(`.player-area--you .hand [data-card-id="${card.dataset["drawnId"]}"]`);
      if (target)
        animate(card, [{ transform: "none" }, { transform: moveTo(card, target) }], {
          duration: DRAW_OUT_MS,
          easing: "ease-in-out",
          fill: "forwards",
        });
    });
  });

  // As they were when the cards set off: neither a card leaving the hand nor the setting restarts the flight.
  const count = useRef(cards.length);
  const stay = useRef(time);
  useEffect(() => {
    const hold = DRAW_IN_MS + (count.current - 1) * DRAW_STAGGER_MS + stay.current;
    flyIn();
    const out = window.setTimeout(() => flyOut(), hold);
    const done = window.setTimeout(() => landed(), hold + DRAW_OUT_MS);
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(done);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`drawn-cards drawn-cards--${place}`}
      style={{ "--drawn-count": cards.length } as CSSProperties}
      aria-hidden="true"
    >
      {cards.map((card) => (
        <div key={card.id} className="drawn-card" data-drawn-id={card.id}>
          <div className="drawn-card__turn">
            <CardPicture card={card} whole />
            <div className="card card--back drawn-card__back">
              <CardBack ownerId={card.ownerId} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
