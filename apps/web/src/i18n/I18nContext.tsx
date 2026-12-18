import { createContext, useContext } from "react";
import { t, tOptional, type Locale, type MessageKey, type Params } from "./index.ts";

const LocaleContext = createContext<Locale>("en");

export const LocaleProvider = LocaleContext.Provider;

export interface Translator {
  readonly locale: Locale;
  (key: MessageKey, params?: Params): string;
  optional(key: string, fallback: string): string;
}

/** Translation function for the current locale. */
export function useT(): Translator {
  const locale = useContext(LocaleContext);
  const fn = (key: MessageKey, params?: Params) => t(locale, key, params);
  return Object.assign(fn, { locale, optional: (key: string, fallback: string) => tOptional(locale, key, fallback) });
}
