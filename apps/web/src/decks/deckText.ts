/**
 * The deck editor's view of a deck text list: card names with counts, main deck, sideboard, commander and signature
 * spell. Same line format the gateway reads ("4 Lightning Bolt", "4x Lightning Bolt", "Lightning Bolt",
 * an optional "(SET) 123" at the end, a "Sideboard" line, a "Commander" line (phase 039), a "Signature Spell" line
 * (phase 043)). Only text handling: whether a card
 * exists or is legal is Forge's answer (checkDeck), never decided here.
 */

export type DeckSection = "main" | "sideboard" | "commander" | "signature";

export interface DeckEntry {
  readonly name: string;
  readonly count: number;
}

export interface DeckList {
  readonly main: readonly DeckEntry[];
  readonly sideboard: readonly DeckEntry[];
  /** The commander (or two partners, or an Oathbreaker deck's oathbreaker); empty for a deck without a commander. */
  readonly commander: readonly DeckEntry[];
  /**
   * An Oathbreaker deck's signature spell (phase 043). Forge puts it into its Commander section and tells it from the
   * oathbreaker by card type; the section of its own only makes the list easier to read.
   */
  readonly signature: readonly DeckEntry[];
}

export const EMPTY_DECK: DeckList = { main: [], sideboard: [], commander: [], signature: [] };

/** A lone "/" between two name halves, with spaces around it; "//" and "Choco/Mog" (a real name) do not match. */
const SINGLE_SLASH = /\s+\/\s+/g;

const LINE = /^(?:(\d+)\s*[xX]?\s+)?(.+?)(?:\s+\([A-Za-z0-9]{2,6}\)(?:\s+\S+)?)?$/;

function header(line: string): DeckSection | null {
  const word = (line.endsWith(":") ? line.slice(0, -1) : line).trim().toLowerCase();
  if (word === "sideboard") return "sideboard";
  if (word === "commander") return "commander";
  if (word === "signature spell") return "signature";
  if (word === "deck" || word === "main" || word === "mainboard") return "main";
  return null;
}

/**
 * Reads a text list. Comments (#, //), empty lines and lines with count 0 are left out; a single " / " in a
 * name becomes Forge's " // " ("Roaring Furnace / Steaming Sauna"); the same
 * name twice in a section is added up. Never throws: the gateway reports what it cannot read.
 */
export function parseDeckText(text: string): DeckList {
  const sections: Record<DeckSection, DeckEntry[]> = { main: [], sideboard: [], commander: [], signature: [] };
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
    const name = m?.[2]?.trim().replace(SINGLE_SLASH, " // ");
    if (!m || !name) continue;
    const count = m[1] === undefined ? 1 : Number(m[1]);
    if (count <= 0) continue;
    sections[current] = addTo(sections[current], name, count);
  }
  return sections;
}

/**
 * The text list for a deck: main deck lines, then "Sideboard", "Commander" and "Signature Spell" with their lines
 * (if any).
 */
export function deckToText(deck: DeckList): string {
  const lines = deck.main.map((e) => `${e.count} ${e.name}`);
  const section = (heading: string, entries: readonly DeckEntry[]) => {
    if (entries.length === 0) return;
    if (lines.length > 0) lines.push("");
    lines.push(heading, ...entries.map((e) => `${e.count} ${e.name}`));
  };
  section("Sideboard", deck.sideboard);
  section("Commander", deck.commander);
  section("Signature Spell", deck.signature);
  return lines.length > 0 ? `${lines.join("\n")}\n` : "";
}

/**
 * Whether the text has a Commander or Signature Spell section with cards (phase 039, 043): such a deck is offered only
 * for the modes with a commander. Only the text's layout; whether the deck is legal there is Forge's answer.
 */
export function isCommanderDeck(text: string): boolean {
  const deck = parseDeckText(text);
  return deck.commander.length > 0 || deck.signature.length > 0;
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

/**
 * Moves one copy to another section; without `to` between main deck and sideboard (commander and signature spell →
 * main deck).
 */
export function moveOne(deck: DeckList, from: DeckSection, name: string, to?: DeckSection): DeckList {
  const target: DeckSection = to ?? (from === "main" ? "sideboard" : "main");
  if (!deck[from].some((e) => e.name.toLowerCase() === name.toLowerCase())) return deck;
  return changeCount(changeCount(deck, from, name, -1), target, name, 1);
}

/** Copies in one section. */
export function countCards(entries: readonly DeckEntry[]): number {
  return entries.reduce((n, e) => n + e.count, 0);
}
