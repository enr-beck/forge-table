import { config } from "../config.ts";
import { readStored, writeStored } from "../net/storage.ts";
import { imageBaseUrl } from "./cardImages.ts";

/**
 * German card names (phase 081). The names come with Forge; the gateway hands them out at /card-names/de. Only what
 * is shown changes: decks, searches and messages to the gateway keep the English name, Forge's key for a card.
 */

/** English name of a card face → its German name; faces without one are missing. */
export type GermanNames = ReadonlyMap<string, string>;

export type CardNameLanguage = "en" | "de";

/** localStorage key of the setting "Card names" ("en" / "de"; missing = the language of the texts). */
export const CARD_NAMES_KEY = "forge-table.cardNames";

/** The chosen language, or null as long as none was chosen: the names then follow the setting "Language". */
export function loadCardNameLanguage(): CardNameLanguage | null {
  const stored = readStored("local", CARD_NAMES_KEY);
  return stored === "de" || stored === "en" ? stored : null;
}

export function saveCardNameLanguage(language: CardNameLanguage): void {
  writeStored("local", CARD_NAMES_KEY, language);
}

/** Asks the gateway for the names; throws if they cannot be loaded. */
export async function fetchGermanNames(): Promise<GermanNames> {
  const answer = await fetch(`${imageBaseUrl(config.gatewayUrl)}/card-names/de`);
  if (!answer.ok) throw new Error(`German card names: ${answer.status}`);
  const names: unknown = await answer.json();
  if (typeof names !== "object" || names === null) throw new Error("German card names: unexpected answer");
  return new Map(Object.entries(names).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/** The German name of a card, both halves of a split card ("Fire // Ice"); the English name where there is none. */
export function germanName(names: GermanNames, name: string): string {
  const whole = names.get(name);
  if (whole !== undefined) return whole;
  if (!name.includes(" // ")) return name;
  return name
    .split(" // ")
    .map((face) => names.get(face) ?? face)
    .join(" // ");
}

/** Card names have at most this many words; longer ones (a few joke cards) stay English inside a text. */
const MAX_WORDS = 10;

/**
 * Forge's line with German card names. Forge puts a card's id behind its name ("Alex cast Shock (82)"), so the name
 * is the longest known one right before an id; a name without an id could as well be an ordinary word ("Shock").
 */
export function germanNamesInText(names: GermanNames, text: string): string {
  if (names.size === 0) return text;
  let out = "";
  let last = 0;
  for (const id of text.matchAll(/ \(\d+\)/g)) {
    const before = text.slice(last, id.index);
    // Where a word starts, from the longest possible name to the shortest.
    const starts = [...before.matchAll(/(?<![\p{L}\p{N}'-])[\p{L}\p{N}]/gu)].map((m) => m.index).slice(-MAX_WORDS);
    const start = starts.find((at) => names.has(before.slice(at)));
    out += start === undefined ? before : before.slice(0, start) + (names.get(before.slice(start)) ?? "");
    out += id[0];
    last = id.index + id[0].length;
  }
  return out + text.slice(last);
}

/**
 * A line of the game log with German card names. Its cards mostly come without an id ("Alex cast Shock targeting
 * [Grizzly Bears]"), so here names of two or more words count anywhere, a single word ("Shock") only with an id behind
 * it or if a card on the table (`visible`) has that name.
 */
export function germanNamesInLog(names: GermanNames, text: string, visible: ReadonlySet<string>): string {
  const line = germanNamesInText(names, text);
  if (names.size === 0) return line;
  let out = "";
  let last = 0;
  // Where words start and end: every start is tried with the longest possible name first.
  const words = [...line.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)];
  words.forEach((word, i) => {
    const start = word.index;
    if (start < last) return;
    for (const end of words.slice(i, i + MAX_WORDS).reverse()) {
      const name = line.slice(start, end.index + end[0].length);
      const german = end !== word || visible.has(name) ? names.get(name) : undefined;
      if (german === undefined) continue;
      out += line.slice(last, start) + german;
      last = start + name.length;
      break;
    }
  });
  return out + line.slice(last);
}
