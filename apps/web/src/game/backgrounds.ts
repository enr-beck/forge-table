import type { ManaColor } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Table backgrounds (phase 011). Which colours a player shows comes from the gateway (PlayerState.colors);
 * here they are only turned into landscapes side by side.
 */

/** localStorage key of the "Backgrounds" setting ("on" / "off"; missing = on). */
export const BACKGROUNDS_KEY = "forge-table.backgrounds";

export function loadBackgroundsSetting(): boolean {
  return readStored("local", BACKGROUNDS_KEY) !== "off";
}

export function saveBackgroundsSetting(on: boolean): void {
  writeStored("local", BACKGROUNDS_KEY, on ? "on" : "off");
}

export interface SceneSlot {
  readonly color: ManaColor;
  /** Position and width in percent of the half. Neighbours overlap by OVERLAP, where they fade into each other. */
  readonly left: number;
  readonly width: number;
  readonly fadeLeft: boolean;
  readonly fadeRight: boolean;
}

/** Overlap of two neighbouring landscapes in percent of the half. */
export const OVERLAP = 12;

/** One landscape per colour letter, side by side; "" (colourless, or nothing seen yet) = the neutral one. */
export function sceneSlots(colors: string): SceneSlot[] {
  const list = (colors === "" ? ["C"] : Array.from(colors)) as ManaColor[];
  const step = 100 / list.length;
  return list.map((color, i) => {
    const fadeLeft = i > 0;
    const fadeRight = i < list.length - 1;
    const left = i * step - (fadeLeft ? OVERLAP / 2 : 0);
    const right = (i + 1) * step + (fadeRight ? OVERLAP / 2 : 0);
    return { color, left, width: right - left, fadeLeft, fadeRight };
  });
}
