import { readStored, writeStored } from "../net/storage.ts";

/** How cards show keyword abilities such as Flying or Trample: not at all, or in one of three layouts. */
export const KEYWORD_ICON_STYLES = ["off", "medallions", "strip", "chips"] as const;
export type KeywordIconStyle = (typeof KEYWORD_ICON_STYLES)[number];

/** localStorage key of the setting "Keyword icons on cards" (one of KEYWORD_ICON_STYLES; missing = medallions). */
export const KEYWORD_ICONS_KEY = "forge-table.keywordIcons";

export function toKeywordIconStyle(value: string | null): KeywordIconStyle {
  return KEYWORD_ICON_STYLES.find((s) => s === value) ?? "medallions";
}

export function loadKeywordIcons(): KeywordIconStyle {
  return toKeywordIconStyle(readStored("local", KEYWORD_ICONS_KEY));
}

export function saveKeywordIcons(style: KeywordIconStyle): void {
  writeStored("local", KEYWORD_ICONS_KEY, style);
}
