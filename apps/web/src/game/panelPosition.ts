import { readStored, writeStored } from "../net/storage.ts";

/**
 * Where a movable panel sits (phase 063): an offset in px from its default place, kept in this browser. A display
 * preference only, nothing goes to the gateway.
 */
export type PanelName = "log" | "stack" | "guide" | "question";

export interface Offset {
  readonly x: number;
  readonly y: number;
}

export const NO_OFFSET: Offset = { x: 0, y: 0 };

export const PANEL_NAMES: readonly PanelName[] = ["log", "stack", "guide", "question"];

const KEY_PREFIX = "forge-table.panel.";

/** Sent on window when all panels go back to their default place (settings). */
export const PANELS_RESET_EVENT = "forge-table:panels-reset";

export const panelKey = (name: PanelName) => KEY_PREFIX + name;

/** The saved offset, or none if nothing (or nothing readable) is saved. */
export function loadOffset(name: PanelName): Offset {
  const raw = readStored("local", panelKey(name));
  if (raw === null) return NO_OFFSET;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return NO_OFFSET;
    const { x, y } = parsed as Record<string, unknown>;
    return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)
      ? { x, y }
      : NO_OFFSET;
  } catch {
    return NO_OFFSET;
  }
}

/** Saves the offset; no offset (the default place) removes the entry. */
export function saveOffset(name: PanelName, offset: Offset): void {
  const isDefault = offset.x === 0 && offset.y === 0;
  writeStored("local", panelKey(name), isDefault ? null : JSON.stringify({ x: offset.x, y: offset.y }));
}

/** Every panel back to its default place, also the ones on screen now. */
export function resetPanelPositions(): void {
  for (const name of PANEL_NAMES) saveOffset(name, NO_OFFSET);
  window.dispatchEvent(new Event(PANELS_RESET_EVENT));
}

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The offset closest to `wanted` that keeps the panel inside its bounds (the table, or the page below the header).
 * `panel` is where the panel is at the offset `current`. A panel larger than the bounds sticks to their left or top
 * edge, so its title bar (the handle, at the top) stays reachable.
 */
export function clampOffset(wanted: Offset, current: Offset, panel: Box, bounds: Box): Offset {
  const clamp = (start: number, size: number, from: number, room: number) =>
    Math.max(Math.min(start, from + room - size), from);
  const left = clamp(panel.left + wanted.x - current.x, panel.width, bounds.left, bounds.width);
  const top = clamp(panel.top + wanted.y - current.y, panel.height, bounds.top, bounds.height);
  return { x: current.x + left - panel.left, y: current.y + top - panel.top };
}
