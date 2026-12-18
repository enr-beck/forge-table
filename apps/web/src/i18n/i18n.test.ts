import { describe, expect, it } from "vitest";
import de from "./de.json";
import en from "./en.json";
import { detectLocale, t } from "./index.ts";

describe("i18n", () => {
  it("de and en have the same keys", () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it("fills placeholders", () => {
    expect(t("en", "app.protocol", { version: 1 })).toBe("Protocol version 1");
  });

  it("detects German", () => {
    expect(detectLocale(["de-DE", "en"])).toBe("de");
    expect(detectLocale(["fr"])).toBe("en");
  });
});
