import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { parseSetSymbols, setSymbol } from "./setSymbols.ts";

const css = readFileSync(createRequire(import.meta.url).resolve("keyrune/css/keyrune.css"), "utf8");

describe("set symbols from Keyrune", () => {
  const symbols = parseSetSymbols(css);

  it("reads a character for each set from Keyrune's CSS", () => {
    expect(symbols.size).toBeGreaterThan(400);
    expect(setSymbol(symbols, "DDS")).toBe("\ue921");
  });

  it("knows the codes Keyrune writes differently", () => {
    for (const set of ["CFX", "COM", "DD1", "AFCr"]) expect(setSymbol(symbols, set)).not.toBeNull();
  });

  it("has none for a set Keyrune does not know, instead of its default symbol", () => {
    expect(setSymbol(symbols, "WC03")).toBeNull();
    expect(setSymbol(symbols, null)).toBeNull();
  });
});
