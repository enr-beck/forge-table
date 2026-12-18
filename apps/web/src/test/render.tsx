import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import type { Locale } from "../i18n/index.ts";

export function renderIn(ui: ReactElement, locale: Locale = "en") {
  return render(<LocaleProvider value={locale}>{ui}</LocaleProvider>);
}
