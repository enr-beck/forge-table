import { useEffect, useEffectEvent, useRef } from "react";
import type { GameState } from "@forge-table/protocol";
import type { SoundPlayer } from "../audio/soundPlayer.ts";
import { attentionKey, gameOverSound, turnSound } from "../game/sounds.ts";
import type { ButtonsState, OpenRequest } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";

/** A click or key press this recently (ms) means the player is watching: no attention sound. */
export const ENGAGED_MS = 4000;
/** No attention sound this soon (ms) after the your-turn sound: one sound is enough. */
const AFTER_TURN_SOUND_MS = 1500;

/**
 * The sounds that follow from today's messages (phase 049): the turn passing, Forge waiting for you, the end of a
 * game. Each plays once per occasion; the first state of a game this tab sees (e.g. after a reload) plays nothing.
 * The attention sound is for a player who is not looking: the tab is in the background, or nothing was clicked or
 * typed for a few seconds. In a background tab the title shows that it is your move until the tab is looked at.
 * Also unlocks the audio on the first click or key press (browsers allow sound only after one).
 */
export function useGameSounds({
  player,
  game,
  buttons,
  request,
  answeredByClient,
  autoPassing,
  winner,
  youName,
}: {
  player: SoundPlayer;
  game: GameState | null;
  buttons: ButtonsState | null;
  request: OpenRequest | null;
  /** The open request is one the client answers itself (useAutoOrder). */
  answeredByClient: boolean;
  /** Auto-pass is about to pass the current priority prompt. */
  autoPassing: boolean;
  /** The game is over: its winner's name (null = draw); undefined = still running. */
  winner: string | null | undefined;
  youName: string | null;
}) {
  const t = useT();
  const lastActive = useRef(-Infinity);
  const lastTurnSound = useRef(-Infinity);
  const baseTitle = useRef<string | null>(null);

  useEffect(() => {
    const onInput = () => {
      lastActive.current = performance.now();
      player.unlock();
    };
    const onVisible = () => {
      if (!document.hidden && baseTitle.current !== null) {
        document.title = baseTitle.current;
        baseTitle.current = null;
      }
    };
    window.addEventListener("pointerdown", onInput, true);
    window.addEventListener("keydown", onInput, true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pointerdown", onInput, true);
      window.removeEventListener("keydown", onInput, true);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [player]);

  const turn = game === null ? null : turnSound(game);
  const turnKey = turn === null ? null : `${turn.key}:${turn.kind}`;
  const attention = game === null ? null : attentionKey(game, buttons, request, answeredByClient, autoPassing);
  const overKey = winner === undefined ? null : `over:${winner ?? ""}`;
  const seen = useRef<{ turn: string | null; attention: string | null; over: string | null } | null>(null);

  const markTitle = (text: string) => {
    if (!document.hidden) return;
    baseTitle.current ??= document.title;
    document.title = `● ${text} – ${baseTitle.current}`;
  };
  const react = useEffectEvent(() => {
    const before = seen.current;
    seen.current = game === null ? null : { turn: turnKey, attention, over: overKey };
    if (before === null || game === null) return; // first state of a game in this tab: nothing to announce
    const now = performance.now();
    if (turn !== null && turnKey !== before.turn) {
      player.play(turn.kind);
      if (turn.kind === "yourTurn") {
        lastTurnSound.current = now;
        markTitle(t("notice.yourTurn"));
      }
    }
    if (attention !== null && attention !== before.attention) {
      const away = document.hidden || now - lastActive.current > ENGAGED_MS;
      if (away && now - lastTurnSound.current > AFTER_TURN_SOUND_MS) player.play("attention");
      markTitle(t("notice.respond"));
    }
    if (overKey !== null && overKey !== before.over && winner !== undefined) {
      const sound = gameOverSound(winner, youName);
      if (sound !== null) player.play(sound);
    }
  });
  const hasGame = game !== null;
  useEffect(() => react(), [hasGame, turnKey, attention, overKey]);
}
