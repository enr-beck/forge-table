import { PROTOCOL_VERSION } from "@forge-table/protocol";
import { t, type Locale } from "./i18n/index.ts";

export function App({ locale }: { locale: Locale }) {
  return (
    <main className="app">
      <h1>{t(locale, "app.title")}</h1>
      <p>{t(locale, "app.tagline")}</p>
      <p className="muted">{t(locale, "app.status.scaffold")}</p>
      <p className="muted">{t(locale, "app.protocol", { version: PROTOCOL_VERSION })}</p>
    </main>
  );
}
