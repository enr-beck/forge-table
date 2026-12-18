import { describe, expect, it } from "vitest";
import de from "./de.json";
import en from "./en.json";
import { detectLocale, t, tOptional } from "./index.ts";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n", () => {
  it("de and en have the same keys", () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it("no text is empty and placeholders match", () => {
    for (const [key, value] of Object.entries(en)) {
      const other = (de as Record<string, string>)[key] ?? "";
      expect(value.trim(), key).not.toBe("");
      expect(other.trim(), key).not.toBe("");
      expect(placeholders(other), key).toEqual(placeholders(value));
    }
  });

  it("fills placeholders", () => {
    expect(t("en", "app.protocol", { version: 1 })).toBe("Protocol version 1");
  });

  it("optional keys fall back to Forge's raw text", () => {
    expect(tOptional("de", "phase.MAIN1", "MAIN1")).toBe("Hauptphase 1");
    expect(tOptional("de", "phase.SOMETHING_NEW", "SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });

  it("detects German", () => {
    expect(detectLocale(["de-DE", "en"])).toBe("de");
    expect(detectLocale(["fr"])).toBe("en");
  });
});
