import type { CardState, DraftCard, DraftLog } from "@forge-table/protocol";
import type { DraftPackState } from "./reducer.ts";

/**
 * Display helpers for the draft (phase 010). No draft or deck rules here: which cards are in a pack,
 * what a legal deck is and who plays whom is decided by Forge and the gateway.
 */

/** Basic land colours in the order of submitDraftDeck.lands. */
export const LAND_COLORS = ["W", "U", "B", "R", "G"] as const;
export type LandColor = (typeof LAND_COLORS)[number];

/** A draft card as a CardState, so the table's Card component (image, text face, preview) can show it. */
export function draftCardState(card: DraftCard, id: number): CardState {
  return {
    id,
    hidden: false,
    zone: "other",
    ownerId: null,
    controllerId: null,
    name: card.name,
    manaCost: card.manaCost,
    typeLine: card.typeLine,
    text: card.text,
    power: wholeNumber(card.power),
    toughness: wholeNumber(card.toughness),
    loyalty: card.loyalty,
    setCode: card.setCode,
    imageKey: card.imageKey,
    tapped: false,
    faceDown: false,
    sick: false,
    token: false,
    damage: 0,
    attachedToId: null,
    counters: {},
    keywords: [],
    emblem: false,
    otherFace: null,
    currentText: null,
    rarity: card.rarity,
    // DraftCard has no frame from Forge: the art-only face stays neutral.
    frameColors: null,
    layout: null,
    parts: [],
    exiledCardIds: [],
  };
}

function wholeNumber(value: string | null): number | null {
  return value !== null && /^-?\d+$/.test(value) ? Number(value) : null;
}

/** Group order for showing a pool: the colours Forge reports, mono-coloured first, then multicoloured, then colourless, lands last. */
function displayGroup({ colors, typeLine }: DraftCard): number {
  if (/\bLand\b/.test(typeLine)) return 8;
  if (colors.length === 0) return 7;
  if (colors.length > 1) return 6;
  return LAND_COLORS.indexOf(colors as LandColor) + 1;
}

/** Pool indices sorted for display: by colour group (lands last), then by name. The indices themselves stay as the gateway sent them. */
export function sortedPoolIndices(pool: readonly DraftCard[]): number[] {
  return pool
    .map((_, i) => i)
    .sort((a, b) => {
      const ca = pool[a];
      const cb = pool[b];
      if (!ca || !cb) return 0;
      return displayGroup(ca) - displayGroup(cb) || ca.name.localeCompare(cb.name) || a - b;
    });
}

/** Groups pool indices by card name (copies may have different art), in the order the names first appear. */
export function stackCopies(pool: readonly DraftCard[], indices: readonly number[]): number[][] {
  const byName = new Map<string, number[]>();
  for (const i of indices) {
    const name = pool[i]?.name;
    if (name === undefined) continue;
    const copies = byName.get(name);
    if (copies) copies.push(i);
    else byName.set(name, [i]);
  }
  return [...byName.values()];
}

/** Forge's rarity letters, rarest first: mythic, rare, special (bonus cards), uncommon, common, basic land. */
const RARITY_ORDER = "MRSUCL";

/** Pack indices sorted for display: rarest first, then like the pool. A pick still sends the gateway's index. */
export function sortedPackIndices(cards: readonly DraftCard[]): number[] {
  const rank = (i: number) => {
    const at = RARITY_ORDER.indexOf(cards[i]?.rarity ?? "?");
    return at === -1 ? RARITY_ORDER.length : at; // token or unknown: last
  };
  return sortedPoolIndices(cards).sort((a, b) => rank(a) - rank(b)); // sort keeps the order of equal cards
}

/**
 * The same indices by Forge's pick score (phase 058), highest first; cards without one (basic lands, unranked)
 * last. Equal scores keep the given order, so the colour order stays the tie-break.
 */
export function byRating(cards: readonly DraftCard[], indices: readonly number[]): number[] {
  const score = (i: number) => cards[i]?.rating ?? -1;
  return [...indices].sort((a, b) => score(b) - score(a));
}

/** Pack indices in the chosen order: rarity and colour, or by score. */
export function packOrder(cards: readonly DraftCard[], sortByRating: boolean): number[] {
  const sorted = sortedPackIndices(cards);
  return sortByRating ? byRating(cards, sorted) : sorted;
}

/** Pool indices in the chosen order: colour, or by score. */
export function poolOrder(pool: readonly DraftCard[], sortByRating: boolean): number[] {
  const sorted = sortedPoolIndices(pool);
  return sortByRating ? byRating(pool, sorted) : sorted;
}

/** Cards in the deck: chosen pool cards plus basic lands. Only a count for display; the gateway checks the deck. */
export function deckCount(main: ReadonlySet<number>, lands: readonly number[]): number {
  return main.size + lands.reduce((sum, n) => sum + n, 0);
}

/** Seconds left on the pick timer, counted down locally from when the pack arrived; null = no timer. */
export function secondsLeft(pack: DraftPackState, nowMs: number): number | null {
  if (pack.secondsLeft === null) return null;
  return Math.max(0, pack.secondsLeft - Math.floor((nowMs - pack.receivedAt) / 1000));
}

/** File name for the downloaded pick log. */
export function pickLogFileName(log: DraftLog): string {
  return `draft-${log.setCode}-${log.seed}.json`;
}

/** The pick log as a JSON text file (pretty-printed, so it can be read and diffed). */
export function pickLogJson(log: DraftLog): string {
  return JSON.stringify(log, null, 2) + "\n";
}
