import { useLayoutEffect, useState } from "react";
import { refKey, type Arrow, type ArrowKind } from "../game/arrows.ts";

const KINDS: readonly ArrowKind[] = ["target", "attack", "block", "targeting"];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly hw: number;
  readonly hh: number;
}

interface Line {
  readonly key: string;
  readonly kind: ArrowKind;
  readonly d: string;
}

/**
 * SVG arrows over the table. Endpoints are the elements with a matching `data-ref` attribute
 * (cards, player avatars, stack items) inside `container`; an arrow whose end is not on screen
 * (e.g. a card in a closed graveyard list) is left out. Purely visual: the same facts are shown as
 * text in the stack, as badges on cards and as marks.
 */
export function ArrowLayer({
  arrows,
  container,
  layoutKey,
}: {
  arrows: readonly Arrow[];
  /**
   * The element the layer covers. Passed as a value (from a callback ref kept in state), not a ref
   * object: a child's layout effect runs before React attaches the parent's ref.
   */
  container: HTMLElement | null;
  /** Anything whose change may move elements (e.g. the game state): positions are measured again. */
  layoutKey: unknown;
}) {
  const [lines, setLines] = useState<readonly Line[]>([]);

  useLayoutEffect(() => {
    const root = container;
    if (!root) return;
    const measure = () => {
      const origin = root.getBoundingClientRect();
      const box = (key: string): Box | null => {
        const el = root.querySelector<HTMLElement>(`[data-ref="${key}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          x: r.left - origin.left + r.width / 2,
          y: r.top - origin.top + r.height / 2,
          hw: r.width / 2,
          hh: r.height / 2,
        };
      };
      const next: Line[] = [];
      arrows.forEach((arrow, index) => {
        const from = box(refKey(arrow.from));
        const to = box(refKey(arrow.to));
        const d = from && to ? curve(from, to, index) : null;
        if (d) next.push({ key: `${arrow.kind}-${refKey(arrow.from)}-${refKey(arrow.to)}`, kind: arrow.kind, d });
      });
      setLines((prev) => (sameLines(prev, next) ? prev : next));
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(root);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [arrows, container, layoutKey]);

  return (
    <svg className="arrow-layer" aria-hidden="true">
      <defs>
        {KINDS.map((kind) => (
          <marker
            key={kind}
            id={`arrowhead-${kind}`}
            className={`arrowhead arrowhead--${kind}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0,0 L10,5 L0,10 z" />
          </marker>
        ))}
      </defs>
      {lines.map((line) => (
        <path
          key={line.key}
          className={`arrow arrow--${line.kind}`}
          d={line.d}
          markerEnd={`url(#arrowhead-${line.kind})`}
        />
      ))}
    </svg>
  );
}

/** A slightly bent curve from the edge of `a` to the edge of `b`; null if both are at the same spot. */
function curve(a: Box, b: Box, index: number): string | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const start = edge(a, dx, dy);
  const end = edge(b, -dx, -dy);
  // Bend sideways so arrows between the same rows do not lie on top of each other.
  const bend = (index % 2 === 0 ? 1 : -1) * Math.min(60, length * 0.15);
  const cx = (start.x + end.x) / 2 - (dy / length) * bend;
  const cy = (start.y + end.y) / 2 + (dx / length) * bend;
  return `M${round(start.x)},${round(start.y)} Q${round(cx)},${round(cy)} ${round(end.x)},${round(end.y)}`;
}

/** Point where a ray from the centre of `box` in direction (dx, dy) leaves the box. */
function edge(box: Box, dx: number, dy: number): { x: number; y: number } {
  const sx = dx === 0 ? Infinity : box.hw / Math.abs(dx);
  const sy = dy === 0 ? Infinity : box.hh / Math.abs(dy);
  const s = Math.min(sx, sy, 1);
  return { x: box.x + dx * s, y: box.y + dy * s };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

function sameLines(a: readonly Line[], b: readonly Line[]): boolean {
  return a.length === b.length && a.every((l, i) => l.key === b[i]?.key && l.d === b[i]?.d);
}
