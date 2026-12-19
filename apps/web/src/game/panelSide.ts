import { readStored, writeStored } from "../net/storage.ts";

/** Which edge of the table the side bar (turn, stack, stops, prompt) is on. */
export type PanelSide = "left" | "right";

/** localStorage key of the "Side bar" setting ("left" / "right"; missing = left). */
export const PANEL_SIDE_KEY = "forge-table.panelSide";

export function loadPanelSide(): PanelSide {
  return readStored("local", PANEL_SIDE_KEY) === "right" ? "right" : "left";
}

export function savePanelSide(side: PanelSide): void {
  writeStored("local", PANEL_SIDE_KEY, side);
}
