import { readStored, writeStored } from "../net/storage.ts";

/**
 * localStorage key of the setting "Lift playable hand cards" ("on" / "off"; missing = on). On: the hand cards
 * Forge marks as usable right now stick out further from the bottom edge. Display only.
 */
export const LIFT_PLAYABLE_KEY = "forge-table.liftPlayable";

export function loadLiftPlayable(): boolean {
  return readStored("local", LIFT_PLAYABLE_KEY) !== "off";
}

export function saveLiftPlayable(on: boolean): void {
  writeStored("local", LIFT_PLAYABLE_KEY, on ? "on" : "off");
}
