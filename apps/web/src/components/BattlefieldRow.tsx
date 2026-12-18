import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { CardState } from "@forge-table/protocol";
import { fitCardWidth, type Slot } from "../game/battlefield.ts";

/** Space between two piles (px); same as --pile-gap in app.css. */
const GAP = 10;
/** Room above and below the cards for their highlight frames (px). */
const FRAME = 14;
/** Below this a card is no longer recognisable: the row scrolls instead (px). */
const MIN_CARD = 44;

/**
 * One row of a battlefield: groups of cards side by side (e.g. lands left, other permanents right), all in
 * the size that fits the row. The size is written straight to the DOM (--card-w), not kept in state:
 * so it is in place before ArrowLayer, a later layout effect of the same commit, measures the cards.
 */
export function BattlefieldRow({
  className,
  groups,
  children,
}: {
  className: string;
  groups: readonly (readonly Slot[])[];
  children: (card: CardState) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const fit = () => {
      if (row.clientWidth === 0) return; // no layout (tests)
      const space = { width: row.clientWidth - GAP, height: row.clientHeight - FRAME };
      const width = fitCardWidth(groups.flat(), space, GAP);
      row.style.setProperty("--card-w", `${Math.floor(Math.max(width, MIN_CARD))}px`);
      row.classList.toggle("battle-row--scroll", width < MIN_CARD);
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(row);
    return () => observer?.disconnect();
  });
  return (
    <div ref={ref} className={`battle-row ${className}`}>
      {groups.map((group, i) => (
        <div key={i} className="battle-row__group">
          {group.map(({ card, width, shift }) => (
            <div
              key={card.id}
              className={`slot ${shift === null ? "" : "slot--covering"}`}
              // Custom properties are not part of React's CSSProperties type.
              style={{ "--slot-w": width, "--slot-shift": shift ?? 0 } as CSSProperties}
            >
              {children(card)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
