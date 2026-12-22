import { useState } from "react";
import type { GameState } from "@forge-table/protocol";
import { addDrawn, drawnCardIds, nextDrawn, NO_DRAWS } from "../game/drawnCards.ts";
import { motionReduced } from "./flight.ts";

/**
 * The cards you just drew, for DrawnCards: `shown` is on its way now, `arrivingIds` are all hand cards not there yet.
 * `paused` (setting off, or the mulligan shows the whole hand large) and the setting "Animations: reduced" put them in the hand at once.
 */
export function useDrawnCards(game: GameState, paused: boolean) {
  const [last, setLast] = useState(game);
  const [queue, setQueue] = useState(NO_DRAWS);
  // Compared while rendering, not in an effect: otherwise a drawn card would flash up in the hand first.
  if (last !== game) {
    setLast(game);
    if (!paused && !motionReduced()) {
      setQueue(addDrawn(queue, drawnCardIds(last, game)));
    }
  }
  return {
    key: queue.key,
    shown: queue.shown,
    arrivingIds: new Set([...queue.shown, ...queue.waiting]),
    landed: () => setQueue(nextDrawn),
  };
}
