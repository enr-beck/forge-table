import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import type { CardState } from "@forge-table/protocol";
import {
  battlefieldLines,
  fitCardWidth,
  MAX_CARD,
  type BattlefieldRows,
  type Line,
  type Slot,
} from "../game/battlefield.ts";

/** Space between two piles (px); same as --pile-gap in app.css. */
const GAP = 10;
/** Room above and below the cards for their highlight frames (px). */
const FRAME = 14;
/** Below this a card is no longer recognisable: the row scrolls instead (px). */
const MIN_CARD = 44;

interface Space {
  readonly width: number;
  readonly height: number;
  readonly outerCover: number;
}

/**
 * One player's battlefield, cut into lines (game/battlefield.ts): a single one for few cards, then creatures next to
 * the middle, behind them lands and other permanents; on a crowded board more lines. The lines are planned from the battlefield's
 * size, kept in state and measured again only when it changes, so a new game state is laid out in the same
 * render (ArrowLayer measures the cards right after it).
 */
export function Battlefield({
  rows,
  children,
  ...props
}: {
  rows: BattlefieldRows;
  children: (card: CardState) => ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "children">) {
  const ref = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<Space | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      if (element.clientWidth === 0) return; // no layout (tests)
      const outer = element.querySelector(".battle-row--outer");
      const next = {
        // The lines' own width, without the battlefield's border.
        width: outer?.clientWidth ?? element.clientWidth,
        height: element.clientHeight,
        outerCover: outer ? spacerMin(outer, "::after") : 0,
      };
      setSpace((prev) =>
        prev && prev.width === next.width && prev.height === next.height && prev.outerCover === next.outerCover
          ? prev
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const lines: Line[] = space
    ? battlefieldLines(rows, { ...space, gap: GAP, frame: FRAME, minCard: MIN_CARD })
    : [
        { kind: "front", groups: [rows.creatures], height: 0, maxCard: MAX_CARD },
        { kind: "back", groups: [rows.lands, rows.others], height: 0, maxCard: MAX_CARD },
      ];
  return (
    <div ref={ref} {...props}>
      {lines.map((line, i) => (
        <BattlefieldRow
          key={i}
          className={`battle-row--${line.kind} ${i === lines.length - 1 ? "battle-row--outer" : ""}`}
          groups={line.groups}
          height={line.height}
          maxCard={line.maxCard}
        >
          {children}
        </BattlefieldRow>
      ))}
    </div>
  );
}

/**
 * One line of a battlefield: groups of cards side by side (e.g. lands left, other permanents right), all in
 * the size that fits the line. The size is written straight to the DOM (--card-w), not kept in state:
 * so it is in place before ArrowLayer, a later layout effect of the same commit, measures the cards.
 * The free space around the groups is made of flexible spacers (app.css); the outer ones have a minimum width where
 * the stack or the prompt box covers the line, so the cards move aside only if there is no other room.
 */
export function BattlefieldRow({
  className,
  groups,
  height,
  maxCard,
  children,
}: {
  className: string;
  groups: readonly (readonly Slot[])[];
  /** Height the line asks for (px, from battlefieldLines); spare height is shared out evenly. 0 = an even share. */
  height: number;
  /** Largest card width (px), also if there is room for more. */
  maxCard: number;
  children: (card: CardState) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const fit = () => {
      if (row.clientWidth === 0) return; // no layout (tests)
      const covered = spacerMin(row, "::before") + spacerMin(row, "::after");
      const between = [...row.querySelectorAll(".battle-row__gap")].reduce((sum, gap) => sum + spacerMin(gap), 0);
      const space = { width: row.clientWidth - covered - between - GAP, height: row.clientHeight - FRAME };
      const width = Math.min(maxCard, fitCardWidth(groups.flat(), space, GAP));
      row.style.setProperty("--card-w", `${Math.floor(Math.max(width, MIN_CARD))}px`);
      row.classList.toggle("battle-row--scroll", width < MIN_CARD);
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(row);
    return () => observer?.disconnect();
  });
  return (
    <div ref={ref} className={`battle-row ${className}`} style={{ flexBasis: `${height}px` }}>
      {groups.map((group, i) => (
        <Fragment key={i}>
          {i > 0 && <div className="battle-row__gap" />}
          <div className="battle-row__group">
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
        </Fragment>
      ))}
    </div>
  );
}

/** Minimum width (px) of a spacer: an element, or one of the row's outer ones. */
function spacerMin(element: Element, side?: "::before" | "::after"): number {
  return parseFloat(getComputedStyle(element, side).minWidth) || 0;
}
