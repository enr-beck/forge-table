import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent, PointerEvent } from "react";
import {
  clampOffset,
  loadOffset,
  NO_OFFSET,
  PANELS_RESET_EVENT,
  saveOffset,
  type Offset,
  type PanelName,
} from "../game/panelPosition.ts";

/** Moving less than this (px) is still a click, e.g. on the collapsed stack. */
export const DRAG_THRESHOLD_PX = 4;

interface Drag {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly origin: Offset;
  /** Beyond the threshold once: from then on it is a drag, not a click. */
  moved: boolean;
}

/** The moved element: the one carrying panelProps (the handle itself if there is none). */
const panelOf = (handle: HTMLElement): Element => handle.closest("[data-panel]") ?? handle;

/** What the panel must stay inside: the nearest element marked data-panel-bounds, else the window. */
function boundsOf(handle: HTMLElement) {
  const marked = handle.closest("[data-panel-bounds]");
  return marked?.getBoundingClientRect() ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

/** The offset closest to `wanted` that keeps this handle's panel inside its bounds. */
const inside = (handle: HTMLElement, wanted: Offset, now: Offset) =>
  clampOffset(wanted, now, panelOf(handle).getBoundingClientRect(), boundsOf(handle));

/**
 * A panel the player can move by its handle (phase 064): drag the handle, double-click it to put the panel back.
 * The place is saved per panel in this browser, and the handle always stays inside the window, also after the
 * window got smaller. Spread `handleProps` on the handle and `panelProps` on the panel (CSS `translate`, so it
 * adds to a `transform` the panel already has). The panel stays inside the nearest element marked
 * `data-panel-bounds` (the table, the page below the header), or the window.
 */
export function useDraggablePanel(name: PanelName) {
  const [offset, setOffsetState] = useState<Offset>(() => loadOffset(name));
  /** The offset for event handlers, also between a move and the next render. */
  const current = useRef(offset);
  const setOffset = useCallback((next: Offset) => {
    current.current = next;
    setOffsetState(next);
  }, []);
  const handle = useRef<HTMLElement | null>(null);
  /** A drag ends with a click on the handle (or a button in it), which must not count as one. */
  const swallowClick = useRef(false);

  /** Pulls the panel back so its handle is inside the window. */
  const keepInside = useCallback(() => {
    const el = handle.current;
    if (el === null) return;
    const now = current.current;
    const kept = inside(el, now, now);
    if (kept.x !== now.x || kept.y !== now.y) setOffset(kept);
  }, [setOffset]);

  useEffect(() => {
    const reset = () => setOffset(NO_OFFSET);
    window.addEventListener(PANELS_RESET_EVENT, reset);
    window.addEventListener("resize", keepInside);
    return () => {
      window.removeEventListener(PANELS_RESET_EVENT, reset);
      window.removeEventListener("resize", keepInside);
    };
  }, [keepInside, setOffset]);

  const ref = useCallback(
    (el: HTMLElement | null) => {
      handle.current = el;
      // A panel that opens at a saved place: the window may be smaller than when it was saved.
      if (el !== null) keepInside();
    },
    [keepInside],
  );

  /** Ends a drag that is still going when the panel goes away (e.g. the question was answered meanwhile). */
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  // Moving and letting go are followed on the window: a quick first move can already leave the handle. No pointer
  // capture, so a click on a button in the handle (close, copy) still reaches the button.
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    swallowClick.current = false;
    if (e.button !== 0) return;
    stopDrag.current?.();
    const d: Drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origin: current.current,
      moved: false,
    };
    const move = (ev: globalThis.PointerEvent) => {
      const el = handle.current;
      if (el === null || ev.pointerId !== d.pointerId) return;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      d.moved = true;
      ev.preventDefault();
      const now = current.current;
      setOffset(inside(el, { x: d.origin.x + dx, y: d.origin.y + dy }, now));
    };
    const end = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== d.pointerId) return;
      stop();
      if (!d.moved) return;
      swallowClick.current = true;
      saveOffset(name, current.current);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stopDrag.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stopDrag.current = stop;
  };
  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onDoubleClick = (e: MouseEvent<HTMLElement>) => {
    if (e.target instanceof Element && e.target.closest("button") !== null) return; // close, copy, …
    setOffset(NO_OFFSET);
    saveOffset(name, NO_OFFSET);
  };

  const moved = offset.x !== 0 || offset.y !== 0;
  const style: CSSProperties | undefined = moved ? { translate: `${offset.x}px ${offset.y}px` } : undefined;
  return {
    /** Whether the panel is away from its default place. */
    moved,
    /** For the moved element. */
    panelProps: { style, "data-panel": name },
    handleProps: {
      ref,
      onPointerDown,
      onClickCapture,
      onDoubleClick,
      "data-panel-handle": name,
    },
  };
}
