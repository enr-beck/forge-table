import type { DraftCard } from "@forge-table/protocol";
import type { DeckEntry } from "./deckText.ts";

/**
 * Groups for showing a deck's cards (phase 041), read from the type line Forge sends. Only for display: a card goes
 * into the first group whose word its type line contains, so artifact creatures are creatures and "Land Creature"
 * is a creature too. Cards still on their way, or that Forge does not know, are in "other".
 */
export const CARD_GROUPS = [
  "creature",
  "planeswalker",
  "battle",
  "instant",
  "sorcery",
  "artifact",
  "enchantment",
  "land",
  "other",
] as const;
export type CardGroup = (typeof CARD_GROUPS)[number];

const GROUP_WORDS: readonly (readonly [CardGroup, RegExp])[] = [
  ["creature", /\bCreature\b/],
  ["planeswalker", /\bPlaneswalker\b/],
  ["battle", /\bBattle\b/],
  ["instant", /\bInstant\b/],
  ["sorcery", /\bSorcery\b/],
  ["artifact", /\bArtifact\b/],
  ["enchantment", /\bEnchantment\b/],
  ["land", /\bLand\b/],
];

export function cardGroup(card: DraftCard | undefined): CardGroup {
  if (!card) return "other";
  return GROUP_WORDS.find(([, word]) => word.test(card.typeLine))?.[0] ?? "other";
}

/** One deck line with Forge's card for it, if known yet. */
export interface ShownEntry extends DeckEntry {
  readonly card: DraftCard | undefined;
}

/** The entries by group, in the order of CARD_GROUPS, each by name; empty groups are left out. */
export function groupEntries(
  entries: readonly DeckEntry[],
  known: Readonly<Record<string, DraftCard>>,
): { group: CardGroup; entries: ShownEntry[] }[] {
  const groups = new Map<CardGroup, ShownEntry[]>();
  for (const e of entries) {
    const card = known[e.name.toLowerCase()];
    const group = cardGroup(card);
    const list = groups.get(group) ?? [];
    list.push({ ...e, card });
    groups.set(group, list);
  }
  return CARD_GROUPS.filter((g) => groups.has(g)).map((group) => ({
    group,
    entries: (groups.get(group) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

/** Columns of the deck editor's cards view (phase 070): the spells by Forge's mana value. */
export const MANA_COLUMNS = ["0-1", "2", "3", "4", "5", "6+"] as const;
export type ManaColumn = (typeof MANA_COLUMNS)[number];

function manaColumn(card: DraftCard): ManaColumn {
  const value = card.manaValue ?? 0;
  if (value <= 1) return "0-1";
  if (value >= 6) return "6+";
  return String(value) as ManaColumn;
}

/** One row of spells: all of them, or those of one card type. */
export interface SpellRow {
  /** null = the spells are not grouped by type. */
  readonly group: CardGroup | null;
  readonly entries: readonly ShownEntry[];
  /** The same entries by column, one list for each of SpellLayout.columns (may be empty). */
  readonly cells: readonly (readonly ShownEntry[])[];
}

export interface SpellLayout {
  /** The mana columns that have cards in any row. */
  readonly columns: readonly ManaColumn[];
  readonly rows: readonly SpellRow[];
  readonly lands: readonly ShownEntry[];
  /** Cards still on their way or unknown to Forge. */
  readonly other: readonly ShownEntry[];
}

/** The main deck for the cards view: spells in rows (by type if wanted) and mana columns, lands and the rest apart. */
export function spellLayout(
  entries: readonly DeckEntry[],
  known: Readonly<Record<string, DraftCard>>,
  byType: boolean,
): SpellLayout {
  const shown = entries
    .map((e): ShownEntry => ({ ...e, card: known[e.name.toLowerCase()] }))
    .sort((a, b) => (a.card?.manaValue ?? 0) - (b.card?.manaValue ?? 0) || a.name.localeCompare(b.name));
  const spells = shown.filter((e) => e.card && cardGroup(e.card) !== "land");
  const inColumn = (list: readonly ShownEntry[], column: ManaColumn) =>
    list.filter((e) => e.card && manaColumn(e.card) === column);
  const columns = MANA_COLUMNS.filter((c) => inColumn(spells, c).length > 0);
  const groups: readonly (CardGroup | null)[] = byType ? CARD_GROUPS : [null];
  const rows = groups
    .map((group) => {
      const inRow = group === null ? spells : spells.filter((e) => cardGroup(e.card) === group);
      return { group, entries: inRow, cells: columns.map((c) => inColumn(inRow, c)) };
    })
    .filter((row) => row.entries.length > 0);
  return {
    columns,
    rows,
    lands: shown.filter((e) => e.card && cardGroup(e.card) === "land"),
    other: shown.filter((e) => !e.card),
  };
}

/** Names of the entries Forge has not answered for yet: neither a card nor "unknown" (lower-case keys). */
export function namesToLookUp(
  entries: readonly DeckEntry[],
  known: Readonly<Record<string, DraftCard>>,
  unknown: Readonly<Record<string, true>>,
): string[] {
  const names = new Map<string, string>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    if (known[key] === undefined && unknown[key] === undefined && !names.has(key)) names.set(key, e.name);
  }
  return [...names.values()];
}
