import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * Shows each new item (a new id) once, for `ms` milliseconds: coin flips, dice and cards flipped onto the battlefield
 * (phase 056). The timer belongs to the item on screen, not to the incoming one: when the incoming item is cleared
 * early (the reducer does so on gameOver and on a reset), the shown one still goes away after its time.
 */
export function useShownOnce<T extends { readonly id: number }>(item: T | null, ms: number): T | null {
  const [shown, setShown] = useState<T | null>(null);
  const shownId = useRef<number | null>(null);
  const id = item?.id ?? null;
  const show = useEffectEvent(() => setShown(item));
  useEffect(() => {
    if (id === null || id === shownId.current) return;
    shownId.current = id;
    show();
  }, [id]);
  useEffect(() => {
    if (shown === null) return;
    const timer = window.setTimeout(() => setShown(null), ms);
    return () => window.clearTimeout(timer);
  }, [shown, ms]);
  return shown;
}
