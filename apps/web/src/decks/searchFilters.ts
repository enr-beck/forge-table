import { COLOR_LETTERS } from "./colorFilter.ts";

/**
 * The deck editor's filter buttons (phase 077): they only write Forge's search shortcuts into the search field and read
 * them back from there. Which cards match is up to Forge; nothing here knows a card.
 */

/** How the chosen colours are meant: one of them, all (and maybe more), exactly these, none but these. */
export const COLOR_MODES = ["any", "all", "exact", "atMost"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

/** Mana value buttons; the last one stands for "this much or more". */
export const MANA_VALUES = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const MANA_MAX = 7;

export const TYPE_FILTERS = [
  "creature",
  "instant",
  "sorcery",
  "artifact",
  "enchantment",
  "planeswalker",
  "land",
] as const;
export type TypeFilter = (typeof TYPE_FILTERS)[number];

export const RARITY_FILTERS = ["common", "uncommon", "rare", "mythic"] as const;
export type RarityFilter = (typeof RARITY_FILTERS)[number];

/** Common keywords as Forge writes them; all the others are typed ("kw:cycling"). */
export const KEYWORD_FILTERS = [
  "flying",
  "trample",
  "haste",
  "vigilance",
  "lifelink",
  "deathtouch",
  "first strike",
  "double strike",
  "reach",
  "menace",
  "flash",
  "hexproof",
  "ward",
  "indestructible",
  "defender",
  "prowess",
] as const;
export type KeywordFilter = (typeof KEYWORD_FILTERS)[number];

export interface SearchFilters {
  /** Letters from COLOR_LETTERS in that order; C = colourless, together with colours only in the mode "any". */
  readonly colors: string;
  /** null: the text does not tell, as with no colour or a single "c:r" ("any" and "all" mean the same there). */
  readonly colorMode: ColorMode | null;
  readonly multicolor: boolean;
  readonly mana: readonly number[];
  readonly types: readonly TypeFilter[];
  readonly rarities: readonly RarityFilter[];
  /** All of them have to be on the card, unlike the types, mana values and rarities, where one is enough. */
  readonly keywords: readonly KeywordFilter[];
}

export const NO_FILTERS: SearchFilters = {
  colors: "",
  colorMode: null,
  multicolor: false,
  mana: [],
  types: [],
  rarities: [],
  keywords: [],
};

/** What the search text says: the part the buttons show, and everything else as typed. */
export interface ParsedSearch {
  readonly filters: SearchFilters;
  readonly rest: string;
}

/** The parts of a search as the gateway reads them (CardQuery.PART): a bracket, a bar or a word; quotes hold words together. */
const PART = /[()|]|(?:[^\s()|"]|"[^"]*"?)+/g;
/** A word that looks like a shortcut ("t:elf", "mv<=2"): without one, the gateway takes the text as one phrase. */
const SHORTCUT = /^-?[a-z]+(?:!=|<=|>=|[:=<>!]).+/i;

/** A part of the search that belongs together: a word or a bracket, with a "-" or "not" before it. */
interface Term {
  /** Position in the text. */
  readonly start: number;
  readonly end: number;
  /** The words, in lower case; for a bracket, those between "or" (null = something else is inside). */
  readonly words: readonly string[] | null;
}

export function parseSearch(text: string): ParsedSearch {
  const terms = splitTerms(text);
  // "a or b" outside of brackets: no word applies to the whole search, so the buttons take none of them.
  if (terms === null) return { filters: NO_FILTERS, rest: text };
  let filters = NO_FILTERS;
  const taken = new Set<string>();
  let rest = "";
  let from = 0;
  for (const term of terms) {
    const read = term.words && readTerm(term.words);
    if (!read) continue;
    if (read.keywords) {
      filters = { ...filters, keywords: [...new Set([...filters.keywords, ...read.keywords])] };
    } else {
      // One term per row of buttons; a second one ("c:r c:g") stays text.
      const keys = Object.keys(read);
      if (keys.some((key) => taken.has(key))) continue;
      for (const key of keys) taken.add(key);
      filters = { ...filters, ...read };
    }
    rest += text.slice(from, term.start);
    from = term.end;
  }
  if (from === 0) return { filters, rest: text };
  rest = (rest + text.slice(from)).replace(/\s+/g, " ").trim();
  return { filters, rest: rest.replace(/^and\s+|\s+and$/gi, "") };
}

/** The search text with these filters in place of its own; they come first, so that typing goes on at the end. */
export function setFilters(text: string, filters: SearchFilters): string {
  const { filters: before, rest } = parseSearch(text);
  const words = [
    colorWord(filters),
    filters.multicolor ? "c:m" : "",
    manaWord(filters.mana),
    either(TYPE_FILTERS.filter((type) => filters.types.includes(type)).map((type) => `t:${type}`)),
    either(RARITY_FILTERS.filter((rarity) => filters.rarities.includes(rarity)).map((rarity) => `r:${rarity}`)),
    ...KEYWORD_FILTERS.filter((keyword) => filters.keywords.includes(keyword)).map((keyword) =>
      keyword.includes(" ") ? `kw:"${keyword}"` : `kw:${keyword}`,
    ),
  ].filter((word) => word !== "");
  if (words.length === 0) return hasFilters(before) ? onItsOwn(rest) : text;
  const typed = hasFilters(before) ? rest : besideShortcuts(rest.trim());
  return [...words, typed].filter((word) => word !== "").join(" ");
}

export function hasFilters(filters: SearchFilters): boolean {
  return countFilters(filters) > 0;
}

/** How many rows of buttons have one pressed. */
export function countFilters(filters: SearchFilters): number {
  const { colors, multicolor, mana, types, rarities, keywords } = filters;
  const rows = [colors !== "" || multicolor, ...[mana, types, rarities, keywords].map((row) => row.length > 0)];
  return rows.filter(Boolean).length;
}

/** A colour button pressed. "No colour and red" exists only as a choice between both, so elsewhere one replaces the other. */
export function withColor(filters: SearchFilters, letter: string, mode: ColorMode): SearchFilters {
  const on = !filters.colors.includes(letter);
  let chosen = on ? filters.colors + letter : filters.colors.replace(letter, "");
  if (on && mode !== "any") chosen = letter === "C" ? "C" : chosen.replace("C", "");
  return { ...filters, colors: sortColors(chosen), colorMode: mode };
}

export function withColorMode(filters: SearchFilters, mode: ColorMode): SearchFilters {
  const colors = mode !== "any" && filters.colors.length > 1 ? filters.colors.replace("C", "") : filters.colors;
  return { ...filters, colors, colorMode: mode };
}

/** The list with `value` switched on or off. */
export function toggled<T>(list: readonly T[], value: T): readonly T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function sortColors(letters: string): string {
  return COLOR_LETTERS.filter((letter) => letters.includes(letter)).join("");
}

function either(words: readonly string[]): string {
  return words.length > 1 ? `(${words.join(" or ")})` : (words[0] ?? "");
}

function colorWord({ colors, colorMode }: SearchFilters): string {
  const letters = colors.toLowerCase();
  if (letters === "" || letters === "c") return letters === "" ? "" : "c:c";
  switch (colorMode) {
    case "exact":
      return `c=${letters}`;
    case "atMost":
      return `c<=${letters}`;
    case "all":
      return `c:${letters}`;
    default:
      return either(Array.from(letters, (letter) => `c:${letter}`));
  }
}

function manaWord(mana: readonly number[]): string {
  const values = MANA_VALUES.filter((value) => mana.includes(value));
  const first = values[0];
  const last = values.at(-1);
  if (first === undefined || last === undefined) return "";
  const gapless = last - first === values.length - 1;
  if (last === MANA_MAX && gapless) return `mv>=${first}`;
  if (first === 0 && gapless && values.length > 1) return `mv<=${last}`;
  return either(values.map((value) => (value === MANA_MAX ? `mv>=${value}` : `mv=${value}`)));
}

/** The typed text so that it means the same next to a shortcut as on its own. */
function besideShortcuts(text: string): string {
  const parts = text.match(PART) ?? [];
  // Without a shortcut the text is one phrase; next to one, only quotes keep it together.
  if (!parts.some((part) => SHORTCUT.test(part))) {
    return parts.length > 1 && !text.includes('"') ? `"${text}"` : text;
  }
  if (splitTerms(text) !== null) return text;
  // "or" binds weaker than a space: brackets, after closing what is still open in the text.
  const closed = (text.match(/"/g) ?? []).length % 2 === 1 ? `${text}"` : text;
  const count = (bracket: string) => (closed.match(PART) ?? []).filter((part) => part === bracket).length;
  return `(${closed}${")".repeat(Math.max(0, count("(") - count(")")))})`;
}

/** Undoes besideShortcuts' quotes and brackets, where they hold the whole text. */
function onItsOwn(rest: string): string {
  const phrase = /^"([^"]*)"$/.exec(rest)?.[1];
  if (phrase !== undefined) return phrase;
  const terms = splitTerms(rest);
  if (rest.startsWith("(") && rest.endsWith(")") && terms?.length === 1) return rest.slice(1, -1);
  return rest;
}

/** The text's parts that all have to match; null if an "or" stands outside of the brackets. */
function splitTerms(text: string): Term[] | null {
  const terms: Term[] = [];
  let start: number | null = null; // where the term being read begins
  let negated = false;
  let depth = 0;
  let inside: string[] = [];
  let end = 0;
  const finish = (words: readonly string[] | null) => {
    terms.push({ start: start ?? 0, end, words: negated ? null : words });
    start = null;
    negated = false;
    inside = [];
  };
  for (const match of text.matchAll(PART)) {
    const word = match[0].toLowerCase();
    start ??= match.index;
    end = match.index + match[0].length;
    if (depth > 0) {
      if (word === "(") depth++;
      if (word === ")") depth--;
      if (depth === 0) finish(choices(inside));
      else inside.push(word);
    } else if (word === "or" || word === "|") {
      return null;
    } else if (word === "(") {
      depth = 1;
    } else if (word === "-" || word === "not") {
      negated = true;
    } else {
      finish([word]);
    }
  }
  // A bracket or a "-" still being typed.
  if (start !== null) finish(null);
  return terms;
}

/** The words of "a or b or c"; null for anything else. */
function choices(words: readonly string[]): string[] | null {
  const isList = words.length % 2 === 1 && words.every((word, i) => (i % 2 === 1) === (word === "or" || word === "|"));
  return isList ? words.filter((_, i) => i % 2 === 0) : null;
}

/** What a word, or a choice between words, means as buttons; null if there are no buttons for it. */
function readTerm(words: readonly string[]): Partial<SearchFilters> | null {
  return readColors(words) ?? readMana(words) ?? readTypes(words) ?? readRarities(words) ?? readKeyword(words);
}

function readColors(words: readonly string[]): Partial<SearchFilters> | null {
  const read = words.map((word) => /^(?:c|color)(:|=|!|>=|<=)([wubrgmc]+)$/.exec(word));
  if (read.length === 1) {
    const [, op, value] = read[0] ?? [];
    if (op === undefined || value === undefined) return null;
    if (value === "m" && op !== "<=") return { multicolor: true };
    if (value === "c" && op !== "!" && op !== ">=") return { colors: "C", colorMode: null };
    if (!/^[wubrg]+$/.test(value)) return null;
    const colors = sortColors(value.toUpperCase());
    if (op === "<=") return { colors, colorMode: "atMost" };
    if (op === "=" || op === "!") return { colors, colorMode: "exact" };
    return { colors, colorMode: colors.length > 1 ? "all" : null };
  }
  const letters = read.map((m) => (m?.[1] === ":" && /^[wubrgc]$/.test(m[2] ?? "") ? m[2] : undefined));
  if (letters.includes(undefined)) return null;
  return { colors: sortColors(letters.join("").toUpperCase()), colorMode: "any" };
}

function readMana(words: readonly string[]): Partial<SearchFilters> | null {
  const mana = new Set<number>();
  for (const word of words) {
    const m = /^(?:m|mv|cmc|manavalue)(:|=|!|<=|>=|<|>)(\d+)$/.exec(word);
    if (!m) return null;
    const op = m[1] ?? "";
    const value = Number(m[2]);
    const matches = (n: number) =>
      op === "<="
        ? n <= value
        : op === "<"
          ? n < value
          : op === ">="
            ? n >= value
            : op === ">"
              ? n > value
              : n === value;
    // The last button is 7, 8, 9 … at once: only words that treat all of these alike have buttons.
    const alike = op.startsWith(">") ? matches(MANA_MAX) : (op === "<" ? value - 1 : value) < MANA_MAX;
    if (!alike) return null;
    for (const n of MANA_VALUES) if (matches(n)) mana.add(n);
  }
  return mana.size > 0 ? { mana: [...mana].sort((a, b) => a - b) } : null;
}

function readTypes(words: readonly string[]): Partial<SearchFilters> | null {
  const types = readNames(words, /^(?:t|type)[:=](.+)$/, (value) => TYPE_FILTERS.find((type) => type === value));
  return types && { types };
}

function readRarities(words: readonly string[]): Partial<SearchFilters> | null {
  const rarities = readNames(words, /^(?:r|rarity)[:=!](.+)$/, (value) =>
    RARITY_FILTERS.find((rarity) => rarity === value || rarity[0] === value),
  );
  return rarities && { rarities };
}

/** One keyword: "a or b" has no buttons, they mean "a and b". */
function readKeyword(words: readonly string[]): Partial<SearchFilters> | null {
  if (words.length !== 1) return null;
  const keywords = readNames(words, /^(?:kw|keyword)[:=](.+)$/, (value) =>
    KEYWORD_FILTERS.find((keyword) => keyword === value.replaceAll('"', "")),
  );
  return keywords && { keywords };
}

function readNames<T>(words: readonly string[], shape: RegExp, find: (value: string) => T | undefined): T[] | null {
  const found = words.map((word) => find(shape.exec(word)?.[1] ?? ""));
  return found.includes(undefined) ? null : [...new Set(found as T[])];
}
