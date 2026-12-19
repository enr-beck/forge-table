/**
 * The deck editor's view of a deck text list: card names with counts, main deck and sideboard.
 * Same line format the gateway reads ("4 Lightning Bolt", "4x Lightning Bolt", "Lightning Bolt",
 * an optional "(SET) 123" at the end, a "Sideboard" line). Only text handling: whether a card
 * exists or is legal is Forge's answer (checkDeck), never decided here.
 */

export type DeckSection = "main" | "sideboard";

export interface DeckEntry {
  readonly name: string;
  readonly count: number;
}

export interface DeckList {
  readonly main: readonly DeckEntry[];
  readonly sideboard: readonly DeckEntry[];
}

export const EMPTY_DECK: DeckList = { main: [], sideboard: [] };

const LINE = /^(?:(\d+)\s*[xX]?\s+)?(.+?)(?:\s+\([A-Za-z0-9]{2,6}\)(?:\s+\S+)?)?$/;

function header(line: string): DeckSection | null {
  const word = (line.endsWith(":") ? line.slice(0, -1) : line).trim().toLowerCase();
  if (word === "sideboard") return "sideboard";
  if (word === "deck" || word === "main" || word === "mainboard") return "main";
  return null;
}

/**
 * Reads a text list. Comments (#, //), empty lines and lines with count 0 are left out; the same
 * name twice in a section is added up. Never throws: the gateway reports what it cannot read.
 */
export function parseDeckText(text: string): DeckList {
  const sections: Record<DeckSection, DeckEntry[]> = { main: [], sideboard: [] };
  let current: DeckSection = "main";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#") || line.startsWith("//")) continue;
    const section = header(line);
    if (section) {
      current = section;
      continue;
    }
    const m = LINE.exec(line);
    const name = m?.[2]?.trim();
    if (!m || !name) continue;
    const count = m[1] === undefined ? 1 : Number(m[1]);
    if (count <= 0) continue;
    sections[current] = addTo(sections[current], name, count);
  }
  return sections;
}

/** The text list for a deck: main deck lines, then "Sideboard" and its lines (if any). */
export function deckToText(deck: DeckList): string {
  const lines = deck.main.map((e) => `${e.count} ${e.name}`);
  if (deck.sideboard.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push("Sideboard", ...deck.sideboard.map((e) => `${e.count} ${e.name}`));
  }
  return lines.length > 0 ? `${lines.join("\n")}\n` : "";
}

function addTo(entries: readonly DeckEntry[], name: string, delta: number): DeckEntry[] {
  const i = entries.findIndex((e) => e.name.toLowerCase() === name.toLowerCase());
  if (i < 0) return delta > 0 ? [...entries, { name, count: delta }] : [...entries];
  const out = [...entries];
  const count = (out[i]?.count ?? 0) + delta;
  if (count > 0) out[i] = { name: out[i]?.name ?? name, count };
  else out.splice(i, 1);
  return out;
}

/** Adds (delta > 0) or removes (delta < 0) copies of a card; at 0 the line goes. */
export function changeCount(deck: DeckList, section: DeckSection, name: string, delta: number): DeckList {
  return { ...deck, [section]: addTo(deck[section], name, delta) };
}

/** Moves one copy between main deck and sideboard. */
export function moveOne(deck: DeckList, from: DeckSection, name: string): DeckList {
  const to: DeckSection = from === "main" ? "sideboard" : "main";
  if (!deck[from].some((e) => e.name.toLowerCase() === name.toLowerCase())) return deck;
  return changeCount(changeCount(deck, from, name, -1), to, name, 1);
}

/** Copies in one section. */
export function countCards(entries: readonly DeckEntry[]): number {
  return entries.reduce((n, e) => n + e.count, 0);
}
