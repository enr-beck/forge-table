/** Where the tutorial's note stands (phase 080): beside what it is about, never over it if there is room. */

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Distance between the note and what it points at, and to the window's edge, in px. */
export const GAP_PX = 14;

/** The smallest box around all boxes, or null if there is none. */
export function union(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  const right = Math.max(...boxes.map((b) => b.left + b.width));
  const bottom = Math.max(...boxes.map((b) => b.top + b.height));
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Above the target, else below, right or left of it: the first side with room for the whole note. Without a target,
 * or with room on no side, in the middle of the window.
 */
export function placeBubble(target: Box | null, note: Size, window: Size): { left: number; top: number } {
  const maxLeft = window.width - note.width - GAP_PX;
  const maxTop = window.height - note.height - GAP_PX;
  const fit = (value: number, max: number) => Math.round(Math.max(GAP_PX, Math.min(value, max)));
  const middle = {
    left: fit((window.width - note.width) / 2, maxLeft),
    top: fit((window.height - note.height) / 2, maxTop),
  };
  if (target === null) return middle;
  const left = fit(target.left + target.width / 2 - note.width / 2, maxLeft);
  const top = fit(target.top + target.height / 2 - note.height / 2, maxTop);
  const above = target.top - GAP_PX - note.height;
  const below = target.top + target.height + GAP_PX;
  const right = target.left + target.width + GAP_PX;
  const before = target.left - GAP_PX - note.width;
  if (above >= GAP_PX) return { left, top: Math.round(above) };
  if (below <= maxTop) return { left, top: Math.round(below) };
  if (right <= maxLeft) return { left: Math.round(right), top };
  if (before >= GAP_PX) return { left: Math.round(before), top };
  return middle;
}
