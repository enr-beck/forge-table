import { useEffect, useRef } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { AutoSettings } from "../game/autoSettings.ts";
import type { ButtonsState } from "../game/reducer.ts";

/** Wait before passing, so you see what is on the stack (above all the opponent's spells) before it resolves. */
export const AUTO_PASS_DELAY_MS = 1000;

/**
 * Presses OK for you when you cannot do anything. Forge decides when that is: buttons.autoPass (something is on
 * the stack and you cannot respond) and buttons.autoEndMain (your main phase, nothing left to play). The main
 * phase ends only after you clicked a card in it, so a turn never runs through before you saw your draw.
 * Each prompt gets its own wait; new buttons or anything you do end it.
 * phaseKey: changes with every turn and phase.
 */
export function useAutoPass(
  settings: AutoSettings,
  buttons: ButtonsState | null,
  phaseKey: string,
  onAction: (action: ClientAction) => void,
) {
  const send = useRef(onAction);
  send.current = onAction;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // After Cancel / Undo nothing is passed until your next action: Undo can lead back to the prompt that was
  // just passed, and passing it again would undo the undo.
  const paused = useRef(false);
  const playedIn = useRef<string | null>(null);
  const { autoPass, autoEndMain } = settings;

  useEffect(() => {
    if (paused.current || buttons === null || !buttons.okEnabled) return;
    const due =
      (autoPass && buttons.autoPass) || (autoEndMain && buttons.autoEndMain && playedIn.current === phaseKey);
    if (!due) return;
    timer.current = setTimeout(() => send.current({ kind: "ok" }), AUTO_PASS_DELAY_MS);
    return () => clearTimeout(timer.current);
  }, [autoPass, autoEndMain, buttons, phaseKey]);

  return {
    /** Call for every action of the player: a pass still waiting must not hit the prompt that follows it. */
    noteAction: (action: ClientAction) => {
      clearTimeout(timer.current);
      paused.current = action.kind === "cancel" || action.kind === "undo";
      if (action.kind === "selectCard") playedIn.current = phaseKey;
    },
  };
}
