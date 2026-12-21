import { readStored, writeStored } from "../net/storage.ts";

/**
 * localStorage key of the setting "Keyword icons on cards" ("on" / "off"; missing = on). On: cards on the table
 * show small icons for keyword abilities such as Flying or Trample. Display only.
 */
export const KEYWORD_ICONS_KEY = "forge-table.keywordIcons";

export function loadKeywordIcons(): boolean {
  return readStored("local", KEYWORD_ICONS_KEY) !== "off";
}

export function saveKeywordIcons(on: boolean): void {
  writeStored("local", KEYWORD_ICONS_KEY, on ? "on" : "off");
}
