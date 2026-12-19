import { useEffect, useRef, useState } from "react";

/** How long a life change stays on screen; the CSS animation (life-change in app.css) takes the same time. */
export const LIFE_CHANGE_MS = 1800;

interface LifeChange {
  readonly key: number;
  readonly amount: number;
}

/**
 * Animated "-3" / "+2" at a player's life total whenever it changes, whatever the reason (damage, life loss,
 * life paid, life gain). Only compares the totals Forge sent. Changes in quick succession stand side by side.
 */
export function LifeChanges({ life }: { life: number }) {
  const [changes, setChanges] = useState<readonly LifeChange[]>([]);
  const shownLife = useRef(life);
  const nextKey = useRef(0);

  useEffect(() => {
    const amount = life - shownLife.current;
    shownLife.current = life;
    if (amount === 0) return;
    const key = nextKey.current++;
    setChanges((list) => [...list, { key, amount }]);
  }, [life]);

  return (
    <span className="life-changes" aria-hidden="true">
      {changes.map((c) => (
        <LifeChangeNumber
          key={c.key}
          amount={c.amount}
          onDone={() => setChanges((list) => list.filter((x) => x.key !== c.key))}
        />
      ))}
    </span>
  );
}

function LifeChangeNumber({ amount, onDone }: { amount: number; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timer = setTimeout(() => done.current(), LIFE_CHANGE_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <span className={`life-change ${amount < 0 ? "life-change--loss" : "life-change--gain"}`}>
      {amount > 0 ? `+${amount}` : amount}
    </span>
  );
}
