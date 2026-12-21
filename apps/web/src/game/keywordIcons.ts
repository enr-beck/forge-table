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

/** Where the icons of one style start and which way they grow: from the corner (x, y) along the direction. */
export interface KeywordIconLayout {
  readonly direction: "horizontal" | "vertical";
  readonly x: "left" | "right";
  readonly y: "top" | "bottom";
}
export type KeywordIconLayouts = Readonly<Record<Exclude<KeywordIconStyle, "off">, KeywordIconLayout>>;

export const DEFAULT_KEYWORD_ICON_LAYOUTS: KeywordIconLayouts = {
  medallions: { direction: "vertical", x: "left", y: "bottom" },
  strip: { direction: "horizontal", x: "left", y: "bottom" },
  chips: { direction: "horizontal", x: "left", y: "bottom" },
};

/** localStorage key of the layout of each style (JSON; missing or unreadable parts = the defaults). */
export const KEYWORD_ICON_LAYOUTS_KEY = "forge-table.keywordIconLayouts";

function toLayout(value: unknown, fallback: KeywordIconLayout): KeywordIconLayout {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return {
    direction: v["direction"] === "horizontal" || v["direction"] === "vertical" ? v["direction"] : fallback.direction,
    x: v["x"] === "left" || v["x"] === "right" ? v["x"] : fallback.x,
    y: v["y"] === "top" || v["y"] === "bottom" ? v["y"] : fallback.y,
  };
}

export function toKeywordIconLayouts(stored: string | null): KeywordIconLayouts {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored ?? "null");
  } catch {
    parsed = null;
  }
  const all = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<string, unknown>;
  const d = DEFAULT_KEYWORD_ICON_LAYOUTS;
  return {
    medallions: toLayout(all["medallions"], d.medallions),
    strip: toLayout(all["strip"], d.strip),
    chips: toLayout(all["chips"], d.chips),
  };
}

export function loadKeywordIconLayouts(): KeywordIconLayouts {
  return toKeywordIconLayouts(readStored("local", KEYWORD_ICON_LAYOUTS_KEY));
}

export function saveKeywordIconLayouts(layouts: KeywordIconLayouts): void {
  writeStored("local", KEYWORD_ICON_LAYOUTS_KEY, JSON.stringify(layouts));
}
