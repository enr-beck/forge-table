import { readStored, writeStored } from "../net/storage.ts";
import en from "./en.json";
import de from "./de.json";

export type Locale = "de" | "en";
export const LOCALES: readonly Locale[] = ["de", "en"];
export type MessageKey = keyof typeof en;
export type Params = Record<string, string | number>;

const catalogs: Record<Locale, Record<MessageKey, string>> = { en, de };

export function detectLocale(languages: readonly string[]): Locale {
  return languages.some((l) => l.toLowerCase().startsWith("de")) ? "de" : "en";
}

/** localStorage key of the setting "Language" (missing = the browser's language). */
export const LOCALE_KEY = "forge-table.locale";

/** The chosen language, or the browser's as long as none was chosen. */
export function loadLocale(languages: readonly string[]): Locale {
  const stored = readStored("local", LOCALE_KEY);
  return LOCALES.find((l) => l === stored) ?? detectLocale(languages);
}

export function saveLocale(locale: Locale): void {
  writeStored("local", LOCALE_KEY, locale);
}

export function isMessageKey(key: string): key is MessageKey {
  return Object.hasOwn(en, key);
}

/** Looks up a UI text and fills {placeholders}. */
export function t(locale: Locale, key: MessageKey, params: Params = {}): string {
  const template = catalogs[locale][key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/** For keys built from Forge data (e.g. phase names): the translation, or `fallback` if there is none. */
export function tOptional(locale: Locale, key: string, fallback: string): string {
  return isMessageKey(key) ? t(locale, key) : fallback;
}
