import { describe, expect, it } from "vitest";
import { textChanged } from "./cardText.ts";

describe("textChanged (phase 056)", () => {
  it("is false for a card nothing happened to, also with other line endings", () => {
    expect(textChanged("Flying, vigilance", "Flying, vigilance")).toBe(false);
    expect(textChanged("Flying\n\n{T}: Add {G}.", "Flying\r\n\r\n{T}: Add {G}.")).toBe(false);
    expect(textChanged("", null)).toBe(false);
    expect(textChanged(null, null)).toBe(false);
  });

  it("is true for gained and lost abilities", () => {
    expect(textChanged("", "Flying")).toBe(true);
    expect(textChanged("{T}: Add {G}.", "Flying\r\n\r\n{T}: Add {G}.")).toBe(true);
    expect(textChanged("Flying, vigilance", null)).toBe(true);
  });
});
