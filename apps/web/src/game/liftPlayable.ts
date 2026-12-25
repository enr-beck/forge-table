import { storedFlag, storeFlag } from "../net/storage.ts";

/**
 * localStorage key of the setting "Lift playable hand cards" ("on" / "off"; missing = on). On: the hand cards
 * Forge marks as usable right now stick out further from the bottom edge. Display only.
 */
export const LIFT_PLAYABLE_KEY = "forge-table.liftPlayable";

export function loadLiftPlayable(): boolean {
  return storedFlag(LIFT_PLAYABLE_KEY, true);
}

export function saveLiftPlayable(on: boolean): void {
  storeFlag(LIFT_PLAYABLE_KEY, on);
}
