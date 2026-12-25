import { useCallback, useEffect, useMemo, useState } from "react";
import type { CardBackOf } from "../components/CardBacks.tsx";
import { useSettings } from "../components/settings/useSettings.tsx";
import { DEFAULT_LOOK, seatLook, shuffledStyles, wireMotif, type BackgroundLook } from "../game/backgrounds.ts";
import { drawnCardBack, parseCardBack, wireCardBack } from "../game/cardBacks.ts";
import type { Session } from "./useSession.ts";

/**
 * Everybody's card backs (phase 044) and table backgrounds (phase 047): ours from the settings, told to the gateway,
 * and the other players' from the room.
 */
export function useTableLook({ state, gateway }: Session) {
  const { backgrounds, opponentHalf, cardBack } = useSettings().settings;

  // Style "Random" (phase 063): the next one of a shuffled row for each game, also within a match.
  const [randomStyles] = useState(shuffledStyles);
  const [games, setGames] = useState(0);
  const playing = state.game !== null && state.gameOver === null;
  const [wasPlaying, setWasPlaying] = useState(playing);
  if (playing !== wasPlaying) {
    setWasPlaying(playing);
    if (playing) setGames(games + 1);
  }
  const drawnStyle = randomStyles[games % randomStyles.length] ?? DEFAULT_LOOK.style;
  const look = useMemo<BackgroundLook>(
    () => ({ ...backgrounds, style: backgrounds.style === "random" ? drawnStyle : backgrounds.style }),
    [backgrounds, drawnStyle],
  );

  // The gateway learns our card back as soon as we have a seat (also after a resume and in a drafted match), and again
  // when it changes; the room message brings back what it stored.
  const ownSeat = state.room?.seats.find((s) => s.seat === state.seat) ?? null;
  const backId = wireCardBack(cardBack);
  const storedBack = ownSeat === null ? undefined : ownSeat.cardBack;
  useEffect(() => {
    if (storedBack !== undefined && storedBack !== backId) gateway.send({ type: "setCardBack", cardBack: backId });
  }, [storedBack, backId, gateway]);
  // Our table background, the same way: the gateway shows it to the opponent on our half.
  const storedLook = ownSeat === null ? undefined : ownSeat.background;
  useEffect(() => {
    if (storedLook === undefined) return;
    const motif = wireMotif(look);
    if (storedLook?.style === look.style && storedLook.motif === motif) return;
    gateway.send({ type: "setBackground", style: look.style, motif });
  }, [storedLook, look, gateway]);

  // Other players' card backs and backgrounds, by player id: Forge's player names are the room's seat names.
  const youId = state.game?.youId ?? null;
  const roomSeats = state.room?.seats;
  const gamePlayers = state.game?.players;
  const seatOf = useCallback(
    (playerId: number | null | undefined) => {
      const name = gamePlayers?.find((p) => p.id === playerId)?.name;
      const others = roomSeats?.filter((s) => s.seat !== state.seat) ?? [];
      return others.find((s) => s.name === name) ?? (others.length === 1 ? others[0] : undefined);
    },
    [gamePlayers, roomSeats, state.seat],
  );
  const backgroundOf = useCallback(
    (playerId: number) => seatLook(seatOf(playerId)?.background, look, opponentHalf),
    [seatOf, look, opponentHalf],
  );
  const cardBackOf = useCallback<CardBackOf>(
    (playerId) => {
      const own = playerId !== null && playerId !== undefined && playerId === youId;
      const player = gamePlayers?.find((p) => p.id === playerId);
      return drawnCardBack(own ? cardBack : parseCardBack(seatOf(playerId)?.cardBack), {
        colors: player?.colors ?? "",
        name: player?.name ?? null,
      });
    },
    [youId, cardBack, seatOf, gamePlayers],
  );

  return { look, backgroundOf, cardBackOf };
}

export type TableLook = ReturnType<typeof useTableLook>;
