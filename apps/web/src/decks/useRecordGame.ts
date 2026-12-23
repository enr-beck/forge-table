import { useEffect } from "react";
import type { ClientState } from "../game/reducer.ts";
import { seats } from "../game/display.ts";
import { readStored } from "../net/storage.ts";
import { hasFixedDeck } from "../components/decks/modePrecons.ts";
import { addGame, type GameResult } from "./deckStats.ts";

/** Session entry: the deck (key as in deckStats.ts) this tab sent to its room last; none for any other deck text. */
export const PLAYED_DECK_KEY = "forge-table.playedDeck";

/**
 * Counts each finished game for the deck it was played with (phase 071). Not counted: watched games, drafted matches,
 * puzzles, test scenarios, Momir Basic and MoJhoSto (no deck of the player's), and games left without a result from Forge. A player who is
 * out while the others play on has lost, even if they leave before the end.
 */
export function useRecordGame(state: ClientState): void {
  const { room, seat, game, gameOver } = state;
  const table = game === null ? null : seats(game);
  const me = table?.me ?? null;
  const othersLeft = table?.opponents.filter((o) => !o.out).length ?? 0;
  const counted =
    room !== null &&
    seat !== null &&
    me !== null &&
    state.watching === null &&
    state.draft === null &&
    room.puzzle === null &&
    room.scenario === null &&
    !hasFixedDeck(room.mode);
  const id = counted ? `${room.code}-${seat}-${gameOver?.match?.game ?? 1}` : null;
  const against = room?.seats.some((s) => s.seat !== seat && s.kind === "human") ? "friends" : "ai";
  let result: GameResult | null = null;
  if (gameOver === null) {
    // Two others still play. With only one left, Forge's result is about to come and may be a draw.
    if (me?.out && othersLeft >= 2) result = "lost";
  } else if (gameOver.winner !== null) result = gameOver.winner === me?.name ? "won" : "lost";
  // No winner: a draw, unless only we are out (Forge ends a game once every person has lost to the AIs).
  else result = me?.out && othersLeft > 0 ? "lost" : "drawn";

  useEffect(() => {
    if (id === null || result === null) return;
    const deck = readStored("session", PLAYED_DECK_KEY);
    if (deck !== null) addGame({ id, deck, against, result, at: Date.now() });
  }, [id, against, result]);
}
