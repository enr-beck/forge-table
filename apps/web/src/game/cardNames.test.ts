import { describe, expect, it } from "vitest";
import { germanName, germanNamesInLog, germanNamesInText } from "./cardNames.ts";

const NAMES = new Map([
  ["Shock", "Schock"],
  ["Aether Shock", "Ätherschock"],
  ["Lightning Bolt", "Blitzschlag"],
  ["Jace, the Mind Sculptor", "Jace, der Gedankenformer"],
  ["Commit", "Übergabe"],
]);

describe("germanName", () => {
  it("translates known names, also one half of a split card, and keeps the others", () => {
    expect(germanName(NAMES, "Shock")).toBe("Schock");
    expect(germanName(NAMES, "Commit // Memory")).toBe("Übergabe // Memory");
    expect(germanName(NAMES, "Megatog")).toBe("Megatog");
  });
});

describe("germanNamesInText", () => {
  it("translates the longest name in front of a card id", () => {
    expect(germanNamesInText(NAMES, "Alex cast Aether Shock (12) targeting Jace, the Mind Sculptor (7).")).toBe(
      "Alex cast Ätherschock (12) targeting Jace, der Gedankenformer (7).",
    );
  });
  it("leaves names without an id, unknown names and other numbers alone", () => {
    const text = "Shock them. Megatog (3) deals damage (2) to Lightning.";
    expect(germanNamesInText(NAMES, text)).toBe(text);
    expect(germanNamesInText(new Map(), "Shock (1)")).toBe("Shock (1)");
  });
});

describe("germanNamesInLog", () => {
  it("translates names of several words, and single words only for cards on the table", () => {
    const line = "Alex cast Lightning Bolt targeting [Jace, the Mind Sculptor], then Shock.";
    expect(germanNamesInLog(NAMES, line, new Set())).toBe(
      "Alex cast Blitzschlag targeting [Jace, der Gedankenformer], then Shock.",
    );
    expect(germanNamesInLog(NAMES, "Alex cast Shock", new Set(["Shock"]))).toBe("Alex cast Schock");
    expect(germanNamesInLog(NAMES, "Alex cast Shock (3)", new Set())).toBe("Alex cast Schock (3)");
  });
});
