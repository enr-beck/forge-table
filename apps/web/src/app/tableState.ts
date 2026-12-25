import type { PlayerState } from "@forge-table/protocol";
import { seats } from "../game/display.ts";
import type { ClientState } from "../game/reducer.ts";
import { TUTORIAL_ID } from "../tutorial/steps.ts";

/** Our player in the game; null without a game and for spectators. */
export function ownPlayer(state: ClientState): PlayerState | null {
  return state.game ? seats(state.game).me : null;
}

/** The room plays the tutorial (phase 080), one of the puzzles. */
export function isTutorial(state: ClientState): boolean {
  return state.room?.puzzle?.id === TUTORIAL_ID;
}
