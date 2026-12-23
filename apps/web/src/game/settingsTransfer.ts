import { LOCALE_KEY } from "../i18n/index.ts";
import { readStored, writeStored } from "../net/storage.ts";
import { AUTO_KEYS } from "./autoSettings.ts";
import {
  BACKGROUND_COLORS_KEY,
  BACKGROUND_MOTIF_KEY,
  BACKGROUNDS_KEY,
  BLUR_KEY,
  BRIGHTNESS_KEY,
  OPPONENT_HALF_KEY,
} from "./backgrounds.ts";
import { CARD_BACK_KEY } from "./cardBacks.ts";
import { CARD_NAMES_KEY } from "./cardNames.ts";
import { CARD_IMAGE_STYLE_KEY, CARD_IMAGES_KEY, STANDARD_ART_KEY } from "./cardImages.ts";
import { DRAWN_PLACE_KEY } from "./drawnCards.ts";
import { HAND_ZOOM_KEY } from "./handZoom.ts";
import { KEYWORD_ICON_LAYOUTS_KEY, KEYWORD_ICONS_KEY } from "./keywordIcons.ts";
import { LIFT_PLAYABLE_KEY } from "./liftPlayable.ts";
import { MOTION_KEY } from "./motion.ts";
import { SEASON_KEY } from "./season.ts";
import { SOUND_KEYS } from "./sounds.ts";
import { STACK_SIDE_KEY } from "./stackSide.ts";
import { TABLE_OPTION_KEYS } from "./tableOptions.ts";
import { TIMING_KEYS } from "./timings.ts";

/**
 * Everything the settings popup changes, for "Reset", "Export" and "Import" (phase 063). Decks, favourites, phase
 * stops and the player's name are not settings of the popup and stay as they are. A new setting adds its key here.
 */
export const SETTING_KEYS: readonly string[] = [
  ...Object.values(AUTO_KEYS),
  ...Object.values(TIMING_KEYS),
  CARD_IMAGES_KEY,
  CARD_IMAGE_STYLE_KEY,
  STANDARD_ART_KEY,
  CARD_NAMES_KEY,
  KEYWORD_ICONS_KEY,
  KEYWORD_ICON_LAYOUTS_KEY,
  HAND_ZOOM_KEY,
  LIFT_PLAYABLE_KEY,
  DRAWN_PLACE_KEY,
  CARD_BACK_KEY,
  BACKGROUNDS_KEY,
  BACKGROUND_MOTIF_KEY,
  BACKGROUND_COLORS_KEY,
  OPPONENT_HALF_KEY,
  BRIGHTNESS_KEY,
  BLUR_KEY,
  STACK_SIDE_KEY,
  ...Object.values(TABLE_OPTION_KEYS),
  ...Object.values(SOUND_KEYS),
  MOTION_KEY,
  SEASON_KEY,
  LOCALE_KEY,
];

const FORMAT = "forge-table-settings";

/** The settings as the text of a file; settings never changed are left out. */
export function exportSettings(): string {
  const entries = SETTING_KEYS.flatMap((key) => {
    const value = readStored("local", key);
    return value === null ? [] : [[key, value] as const];
  });
  return JSON.stringify({ format: FORMAT, version: 1, settings: Object.fromEntries(entries) }, null, 2);
}

/**
 * Takes over the settings of an exported file; those it leaves out get their defaults. Returns false and changes
 * nothing if the text is not such a file. Unknown keys are ignored, unusable values count as the default on loading.
 */
export function importSettings(text: string): boolean {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return false;
  }
  if (typeof file !== "object" || file === null || !("format" in file) || file.format !== FORMAT) return false;
  if (!("settings" in file) || typeof file.settings !== "object" || file.settings === null) return false;
  const settings = new Map<string, unknown>(Object.entries(file.settings));
  for (const key of SETTING_KEYS) {
    const value = settings.get(key);
    writeStored("local", key, typeof value === "string" ? value : null);
  }
  return true;
}

/** All settings back to their defaults. */
export function resetSettings(): void {
  for (const key of SETTING_KEYS) writeStored("local", key, null);
}
