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
