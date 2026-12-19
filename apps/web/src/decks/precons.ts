import type { Precon } from "@forge-table/protocol";

/** At most this many precons are drawn in the list; the rest is found by typing more (as in ChooseDialog). */
export const SHOWN_PRECONS = 100;

/**
 * Forge's precons that match the search text (in name, set code, set name or description, ignoring case) and are
 * legal in `format` ("" = any). Order of the list (Forge's names, sorted by the gateway) is kept, but names that
 * start with the text come first. Display only: the formats are Forge's verdict from the list.
 */
export function searchPrecons(precons: readonly Precon[], query: string, format: string): Precon[] {
  const q = query.trim().toLowerCase();
  const inFormat = format === "" ? precons : precons.filter((p) => p.formats.includes(format));
  if (q === "") return [...inFormat];
  const starts: Precon[] = [];
  const contains: Precon[] = [];
  for (const p of inFormat) {
    const name = p.name.toLowerCase();
    if (name.startsWith(q)) starts.push(p);
    else if (
      name.includes(q) ||
      p.set?.toLowerCase() === q ||
      (p.setName?.toLowerCase().includes(q) ?? false) ||
      (p.description?.toLowerCase().includes(q) ?? false)
    )
      contains.push(p);
  }
  return [...starts, ...contains];
}

/** A random precon among those Forge finds legal in `format` ("" = all); null when there is none. */
export function randomPrecon(
  precons: readonly Precon[],
  format: string,
  random: () => number = Math.random,
): Precon | null {
  const pool = format === "" ? precons : precons.filter((p) => p.formats.includes(format));
  if (pool.length === 0) return null;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] ?? null;
}

/** "{W}{U}" for colours "WU", for ManaCost; "" for a colourless deck. */
export function colorSymbols(colors: string): string {
  return colors.replace(/[A-Z]/g, (c) => `{${c}}`);
}
