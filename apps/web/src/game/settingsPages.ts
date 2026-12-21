import { readStored, writeStored } from "../net/storage.ts";

/** The pages of the settings popup, in the order of their tabs. */
export const SETTINGS_PAGES = ["play", "cards", "cardback", "background", "table", "sound", "general"] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

/** sessionStorage key: the popup opens again on the page last used in this browser tab. */
export const SETTINGS_PAGE_KEY = "forge-table.settingsPage";

export function loadSettingsPage(): SettingsPage {
  const stored = readStored("session", SETTINGS_PAGE_KEY);
  return SETTINGS_PAGES.find((page) => page === stored) ?? "play";
}

export function saveSettingsPage(page: SettingsPage): void {
  writeStored("session", SETTINGS_PAGE_KEY, page);
}
