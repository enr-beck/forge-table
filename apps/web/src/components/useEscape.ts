import { useEffect, useEffectEvent } from "react";

/** What Escape closes at the moment, in the order it was opened. */
const open: object[] = [];

/** Closes a dialog or menu on Escape, but only the one opened last: a card shown large over a deck list goes first. */
export function useEscape(close: () => void, active = true): void {
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    if (!active) return;
    const self = {};
    open.push(self);
    const onKey = (e: KeyboardEvent) => {
      // Already used by something inside, e.g. an open list of decks.
      if (e.key !== "Escape" || e.defaultPrevented || open.at(-1) !== self) return;
      e.preventDefault();
      onEscape();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      open.splice(open.indexOf(self), 1);
    };
  }, [active]);
}
