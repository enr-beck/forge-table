import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { GameState } from "@forge-table/protocol";
import { DRAW_STAGGER_MS, hiddenDraws, OPPONENT_DRAW_MS, type HiddenDraw } from "../game/drawnCards.ts";
import { CardBack } from "./CardBack.tsx";
import { animate, motionReduced, moveTo } from "./flight.ts";

/**
 * Draws of the other players: small card backs fly from their library to their hand. Only from the numbers everybody
 * sees (library and hand size); which cards they are is not known here.
 */
export function OpponentDraws({
  game,
  off,
  table,
}: {
  game: GameState;
  /** Setting "Drawn cards": off; also while your mulligan covers the table. */
  off: boolean;
  table: HTMLElement | null;
}) {
  const [last, setLast] = useState(game);
  const [flights, setFlights] = useState<readonly (HiddenDraw & { readonly key: number })[]>([]);
  const [nextKey, setNextKey] = useState(0);
  if (last !== game) {
    setLast(game);
    const draws = off || motionReduced() ? [] : hiddenDraws(last, game);
    if (draws.length > 0) {
      setFlights([...flights, ...draws.map((d, i) => ({ ...d, key: nextKey + i }))]);
      setNextKey(nextKey + draws.length);
    }
  }
  return flights.map((f) => (
    <Flight
      key={f.key}
      draw={f}
      table={table}
      onDone={() => setFlights((list) => list.filter((x) => x.key !== f.key))}
    />
  ));
}

function Flight({ draw, table, onDone }: { draw: HiddenDraw; table: HTMLElement | null; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const fly = useEffectEvent(() => {
    const area = table?.querySelector(`.player-area[data-player="${draw.playerId}"]`);
    const library = area?.querySelector(".zone-pile--library")?.getBoundingClientRect();
    // A small opponent (phase 050) has no hand on the table, only its number beside the name.
    const target = area?.querySelector(".hand .card:last-child") ?? area?.querySelector(".player-area__stats");
    if (!library || !target) return;
    ref.current?.querySelectorAll<HTMLElement>(".opponent-draw").forEach((card, i) => {
      Object.assign(card.style, {
        left: `${library.left}px`,
        top: `${library.top}px`,
        width: `${library.width}px`,
        height: `${library.height}px`,
      });
      animate(
        card,
        [
          { transform: "none", opacity: 1 },
          { opacity: 1, offset: 0.8 },
          { transform: moveTo(card, target), opacity: 0 },
        ],
        {
          duration: OPPONENT_DRAW_MS,
          delay: i * DRAW_STAGGER_MS,
          easing: "ease-in-out",
          fill: "both",
        },
      );
    });
  });
  useLayoutEffect(() => fly(), []);
  const done = useEffectEvent(onDone);
  const total = OPPONENT_DRAW_MS + (draw.count - 1) * DRAW_STAGGER_MS;
  useEffect(() => {
    const timer = window.setTimeout(() => done(), total);
    return () => window.clearTimeout(timer);
  }, [total]);
  return (
    <div ref={ref} aria-hidden="true">
      {Array.from({ length: draw.count }, (_, i) => (
        <div key={i} className="opponent-draw">
          <CardBack ownerId={draw.playerId} />
        </div>
      ))}
    </div>
  );
}
