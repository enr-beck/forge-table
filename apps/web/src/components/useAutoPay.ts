import { useEffect, useRef, useState } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { ButtonsState } from "../game/reducer.ts";
import { readStored, writeStored } from "../net/storage.ts";

/** localStorage key of the "Auto mana usage" setting ("on" / "off"; missing = on). */
export const AUTO_PAY_KEY = "forge-table.autoPay";

/**
 * "Auto mana usage": presses Forge's Auto button for you when the mana of a spell or ability you are casting
 * is due. The gateway says when that is (buttons.autoPay); which mana is used is Forge's choice.
 */
export function useAutoPay(buttons: ButtonsState | null, onAction: (action: ClientAction) => void) {
  const [on, setOn] = useState(() => readStored("local", AUTO_PAY_KEY) !== "off");
  const send = useRef(onAction);
  send.current = onAction;
  // True only from the moment Forge can pay until its buttons change to something else. So Auto is pressed
  // once per payment: if Forge could not finish it, the prompt stays for the player.
  const due = on && buttons !== null && buttons.autoPay && buttons.okEnabled;
  useEffect(() => {
    if (due) send.current({ kind: "ok" });
  }, [due]);
  return {
    on,
    onChange: (next: boolean) => {
      writeStored("local", AUTO_PAY_KEY, next ? "on" : "off");
      setOn(next);
    },
  };
}
