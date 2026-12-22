import { parseDeckText } from "./deckText.ts";

/**
 * Card names in texts about decks, shown with the card on hover. Display only: which card is meant is written in
 * the text (markup) or comes from the deck's list.
 *
 * Markup (the deck guides in the language files, own notes): `[[Assault Formation]]`, or with the text to show
 * first, `[[Felothar|Felothar the Steadfast]]` – a short name, a plural, a German form. Everything outside the
 * brackets is plain text: `[[Estrid|Estrid, the Masked]]s Masken`.
 */

/** A piece of a text: plain text, or a card name (`text` = what is shown, `name` = the card's name). */
export type TextPiece = string | { readonly text: string; readonly name: string };

const MARKUP = /\[\[([^[\]|]+?)(?:\|([^[\]|]+?))?\]\]/g;

/** The text split at its markup into plain text and card names. Brackets that are no markup stay plain text. */
export function parseCardMarkup(text: string): TextPiece[] {
  const pieces: TextPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(MARKUP)) {
    if (match.index > last) pieces.push(text.slice(last, match.index));
    const shown = (match[1] ?? "").trim();
    pieces.push({ text: shown, name: (match[2] ?? shown).trim() });
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push(text.slice(last));
  return pieces;
}

/** The text as it is shown, without markup: for lengths and for places without card previews. */
export function plainText(text: string): string {
  return parseCardMarkup(text)
    .map((p) => (typeof p === "string" ? p : p.text))
    .join("");
}

/** The card names the text's markup names, each once, in order. */
export function markedNames(text: string): string[] {
  return [...new Set(parseCardMarkup(text).flatMap((p) => (typeof p === "string" ? [] : [p.name])))];
}

/**
 * For texts without markup (Forge's deck descriptions; own notes besides their markup): the names a text may
 * mention a deck's card by, each mapped to the name in the deck list (see nameForms).
 */
export function mentionNames(deckText: string): ReadonlyMap<string, string> {
  const deck = parseDeckText(deckText);
  return nameForms([...deck.commander, ...deck.main, ...deck.sideboard].map((c) => c.name));
}

/**
 * The forms a text may name these cards by, each mapped to the card's name – the full name, each face of a two-faced
 * card ("Fire // Ice") and a legendary card's short name before the comma ("Estrid, the Masked" → "Estrid").
 */
export function nameForms(cardNames: readonly string[]): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const add = (alias: string, name: string) => {
    const a = alias.trim();
    // Short forms below 3 letters would mark ordinary words.
    if (a.length >= 3 && !names.has(a)) names.set(a, name);
  };
  for (const name of cardNames) add(name, name);
  for (const name of [...names.values()]) {
    for (const face of name.split(" // ")) add(face, name);
    const comma = name.indexOf(",");
    if (comma > 0) add(name.slice(0, comma), name);
  }
  return names;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Splits a plain text at the given names (from mentionNames): whole words only and with the exact case, the
 * longest name first, so "Lightning Bolt" wins over "Lightning". A name directly followed by "s" or "'s" (German
 * and English possessive) counts too; the "s" stays plain text.
 */
export function splitCardMentions(text: string, names: ReadonlyMap<string, string>): TextPiece[] {
  if (text === "") return [];
  if (names.size === 0) return [text];
  const pattern = [...names.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|");
  const regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?=(?:'?s)?(?![\\p{L}\\p{N}]))`, "gu");
  const pieces: TextPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(regex)) {
    if (match.index > last) pieces.push(text.slice(last, match.index));
    pieces.push({ text: match[0], name: names.get(match[0]) ?? match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push(text.slice(last));
  return pieces;
}

/** Markup first, then the deck's names (mentionNames; empty = markup only) in the plain text around it. */
export function cardPieces(text: string, names: ReadonlyMap<string, string>): TextPiece[] {
  return parseCardMarkup(text).flatMap((p) => (typeof p === "string" ? splitCardMentions(p, names) : [p]));
}
