import { useEffect } from "react";
import { readStored, writeStored } from "../net/storage.ts";

/** Setting "Animations" (phase 062): as the system says ("reduce motion"), always reduced, or always shown. */
export const MOTION_SETTINGS = ["system", "reduced", "full"] as const;
export type MotionSetting = (typeof MOTION_SETTINGS)[number];

export const MOTION_KEY = "forge-table.motion";

export function toMotionSetting(value: string | null): MotionSetting {
  return MOTION_SETTINGS.find((m) => m === value) ?? "system";
}

export function loadMotion(): MotionSetting {
  return toMotionSetting(readStored("local", MOTION_KEY));
}

export function saveMotion(motion: MotionSetting): void {
  writeStored("local", MOTION_KEY, motion);
}

/** Writes the result to <html data-motion>: app.css switches its animations off below data-motion="reduced". */
export function useMotion(setting: MotionSetting): void {
  useEffect(() => {
    const system =
      typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const apply = () => {
      const reduced = setting === "reduced" || (setting === "system" && (system?.matches ?? false));
      document.documentElement.dataset["motion"] = reduced ? "reduced" : "full";
    };
    apply();
    system?.addEventListener("change", apply);
    return () => system?.removeEventListener("change", apply);
  }, [setting]);
}
