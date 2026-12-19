import { useEffect, useRef, useState } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { ButtonsState } from "../game/reducer.ts";
import { readStored, writeStored } from "../net/storage.ts";

/** localStorage key of the "auto-pass when I can't respond" setting ("on" / "off"; missing = on). */
export const AUTO_PASS_KEY = "forge-table.autoPass";

/** Wait before passing, so you see what is on the stack (above all the opponent's spells) before it resolves. */
export const AUTO_PASS_DELAY_MS = 1000;

/**
 * Presses OK for you when something is on the stack and you cannot respond. Forge decides when that is
 * (buttons.autoPass). Each prompt gets its own wait; new buttons or anything you do end it.
 */
export function useAutoPass(buttons: ButtonsState | null, onAction: (action: ClientAction) => void) {
  const [on, setOn] = useState(() => readStored("local", AUTO_PASS_KEY) !== "off");
  const send = useRef(onAction);
  send.current = onAction;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // After Cancel / Undo nothing is passed until your next action: Undo can lead back to the prompt that was
  // just passed, and passing it again would undo the undo.
  const paused = useRef(false);

  useEffect(() => {
    if (!on || paused.current || buttons === null || !buttons.autoPass || !buttons.okEnabled) return;
    timer.current = setTimeout(() => send.current({ kind: "ok" }), AUTO_PASS_DELAY_MS);
    return () => clearTimeout(timer.current);
  }, [on, buttons]);

  return {
    on,
    onChange: (next: boolean) => {
      writeStored("local", AUTO_PASS_KEY, next ? "on" : "off");
      setOn(next);
    },
    /** Call for every action of the player: a pass still waiting must not hit the prompt that follows it. */
    noteAction: (action: ClientAction) => {
      clearTimeout(timer.current);
      paused.current = action.kind === "cancel" || action.kind === "undo";
    },
  };
}
