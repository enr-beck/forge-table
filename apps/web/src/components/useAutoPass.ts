import { useEffect, useEffectEvent, useRef } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { AutoSettings } from "../game/autoSettings.ts";
import type { ButtonsState } from "../game/reducer.ts";

/** Wait before passing, so you see what is on the stack (above all the opponent's spells) before it resolves. */
export const AUTO_PASS_DELAY_MS = 1000;

/**
 * Presses OK for you when you cannot do anything. Forge decides when that is: buttons.autoPass (something is on
 * the stack and you cannot respond) and buttons.autoEndMain (your main phase, nothing left to play). So that a
 * turn never runs through before you saw your draw, main phase 1 ends only after you clicked a card in it, and
 * main phase 2 only after you did anything since the upkeep of that turn (e.g. ended main phase 1 yourself).
 * Each prompt gets its own wait; new buttons or anything you do end it.
 */
export function useAutoPass(
  settings: AutoSettings,
  buttons: ButtonsState | null,
  turn: number,
  phase: string | null,
  onAction: (action: ClientAction) => void,
  /**
   * Pass as for autoPass / autoEndMain although Forge did not say so, and also with those settings off: only skipped
   * cards are left (phase 047).
   */
  skipped: { readonly pass: boolean; readonly endMain: boolean } = { pass: false, endMain: false },
) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // After Cancel / Undo nothing is passed until your next action: Undo can lead back to the prompt that was
  // just passed, and passing it again would undo the undo.
  const paused = useRef(false);
  const playedIn = useRef<string | null>(null);
  const actedInTurn = useRef<number | null>(null);
  const phaseKey = `${turn}:${phase}`;
  const { autoPass, autoEndMain } = settings;
  const { pass: skippedPass, endMain: skippedEndMain } = skipped;

  const noteAction = (action: ClientAction) => {
    clearTimeout(timer.current);
    paused.current = action.kind === "cancel" || action.kind === "undo";
    if (action.kind === "selectCard") playedIn.current = phaseKey;
    // The stops are also sent when the table opens, without the player doing anything.
    if (action.kind !== "setPhaseStops" && phase !== "UPKEEP") actedInTurn.current = turn;
  };
  const pass = useEffectEvent(() => {
    noteAction({ kind: "ok" });
    onAction({ kind: "ok" });
  });

  useEffect(() => {
    if (paused.current || buttons === null || !buttons.okEnabled) return;
    const sawDraw = playedIn.current === phaseKey || (phase === "MAIN2" && actedInTurn.current === turn);
    // Skipped cards (phase 047) pass whatever the settings say: the player chose it for this turn. The rule for the
    // draw still holds, so a skipped card never runs the turn through before you saw your draw.
    const due =
      skippedPass ||
      (autoPass && buttons.autoPass) ||
      ((skippedEndMain || (autoEndMain && buttons.autoEndMain)) && sawDraw);
    if (!due) return;
    timer.current = setTimeout(() => pass(), AUTO_PASS_DELAY_MS);
    return () => clearTimeout(timer.current);
  }, [autoPass, autoEndMain, buttons, turn, phase, phaseKey, skippedPass, skippedEndMain]);

  return {
    /** Call for every action of the player: a pass still waiting must not hit the prompt that follows it. */
    noteAction,
  };
}
