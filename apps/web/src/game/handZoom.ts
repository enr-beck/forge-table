import { readStored, writeStored } from "../net/storage.ts";

/** Setting "Enlarge hand cards": how much larger (percent) a card of your hand gets under the pointer. */
export const HAND_ZOOM_KEY = "forge-table.handZoom";
export const HAND_ZOOM_DEFAULT = 50;
export const HAND_ZOOM_MAX = 100;
export const HAND_ZOOM_STEP = 10;

/** The saved percentage, or the default if there is none (or it is unusable). */
export function loadHandZoom(): number {
  const raw = readStored("local", HAND_ZOOM_KEY);
  const percent = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return percent >= 0 && percent <= HAND_ZOOM_MAX ? percent : HAND_ZOOM_DEFAULT;
}

export function saveHandZoom(percent: number): void {
  writeStored("local", HAND_ZOOM_KEY, String(percent));
}
