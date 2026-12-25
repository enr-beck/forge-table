import { afterEach, describe, expect, it } from "vitest";
import { storedChoice, storedFlag, storedNumber, storeFlag } from "./storage.ts";

afterEach(() => localStorage.clear());

describe("stored settings", () => {
  it("a flag is on or off, anything else is the fallback", () => {
    expect([storedFlag("k", true), storedFlag("k", false)]).toEqual([true, false]);
    storeFlag("k", false);
    expect(storedFlag("k", true)).toBe(false);
    storeFlag("k", true);
    expect(storedFlag("k", false)).toBe(true);
    localStorage.setItem("k", "maybe");
    expect([storedFlag("k", true), storedFlag("k", false)]).toEqual([true, false]);
  });

  it("a choice is one of the values", () => {
    expect(storedChoice("k", ["a", "b"], null)).toBeNull();
    localStorage.setItem("k", "b");
    expect(storedChoice("k", ["a", "b"], "a")).toBe("b");
    localStorage.setItem("k", "c");
    expect(storedChoice("k", ["a", "b"], "a")).toBe("a");
  });

  it("a number is within its range, an empty text is no 0", () => {
    for (const [text, value] of [
      ["0", 0],
      ["100", 100],
      ["101", 50],
      ["-1", 50],
      ["", 50],
      ["x", 50],
    ] as const) {
      localStorage.setItem("k", text);
      expect(storedNumber("k", 0, 100, 50), text).toBe(value);
    }
  });
});
