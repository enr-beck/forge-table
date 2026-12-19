import { readStored, writeStored } from "../net/storage.ts";

/** At which edge of the table the stack is shown while something is on it. */
export type StackSide = "left" | "right";

/** localStorage key ("left" / "right"; missing = left). Named after the side bar this setting once moved. */
export const STACK_SIDE_KEY = "forge-table.panelSide";

export function loadStackSide(): StackSide {
  return readStored("local", STACK_SIDE_KEY) === "right" ? "right" : "left";
}

export function saveStackSide(side: StackSide): void {
  writeStored("local", STACK_SIDE_KEY, side);
}
