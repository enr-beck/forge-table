import fontUrl from "keyrune/fonts/keyrune.woff2?url";

/**
 * Set symbols from the font Keyrune (phase 084; font SIL OFL 1.1, CSS GPL-3.0; the symbols themselves are trademarks of
 * Wizards of the Coast). Font and table of characters load only when a list shows symbols.
 */

/** Forge's or our set codes that Keyrune writes differently. */
const ALIASES: Readonly<Record<string, string>> = { afcr: "afc", cfx: "con", com: "cmd", dd1: "evg" };

/** Keyrune's CSS as set code → character: `.ss-dds:before { content: "\e921"; }`. */
export function parseSetSymbols(css: string): ReadonlyMap<string, string> {
  const symbols = new Map<string, string>();
  for (const [, selectors = "", hex = ""] of css.matchAll(/([^{}]+)\{\s*content:\s*"\\([0-9a-f]+)"/g)) {
    for (const [, code = ""] of selectors.matchAll(/\.ss-([a-z0-9]+)::?before/g)) {
      symbols.set(code, String.fromCodePoint(parseInt(hex, 16)));
    }
  }
  return symbols;
}

/** The character for a set, or null when Keyrune has none (World Championship decks, for example). */
export function setSymbol(symbols: ReadonlyMap<string, string>, set: string | null): string | null {
  if (set === null) return null;
  const code = set.toLowerCase();
  return symbols.get(ALIASES[code] ?? code) ?? null;
}

let loading: Promise<ReadonlyMap<string, string>> | null = null;

/** Loads font and table once; the promise fails when the font cannot be loaded, and the next call tries again. */
export function loadSetSymbols(): Promise<ReadonlyMap<string, string>> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function load(): Promise<ReadonlyMap<string, string>> {
  const [css, font] = await Promise.all([
    import("keyrune/css/keyrune.css?raw"),
    new FontFace("Keyrune", `url("${fontUrl}")`).load(),
  ]);
  document.fonts.add(font);
  return parseSetSymbols(css.default);
}
