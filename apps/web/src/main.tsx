import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { loadLocale } from "./i18n/index.ts";
import "@fontsource/cinzel/700.css";
import "./theme.css";
import "./app.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("#root element missing");
}
createRoot(root).render(
  <StrictMode>
    <App initialLocale={loadLocale(navigator.languages)} />
  </StrictMode>,
);
