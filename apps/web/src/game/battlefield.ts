import type { CardState } from "@forge-table/protocol";
import type { CombatRole } from "./marks.ts";

/**
 * Where a battlefield card is shown. Display only: creatures stand in the front row, lands and everything
 * else in the back row. Equal cards share a pile, attachments lie behind their host.
 */

/** Card height / width (63 × 88 mm). */
export const CARD_RATIO = 88 / 63;
/** Visible strip of a covered card, in card widths. */
const PILE_STRIP = 0.22;
const ATTACHED_STRIP = 0.3;
/** How far a tapped card is turned, in degrees. Must match `.card--tapped` in app.css. */
export const TAP_ANGLE = 15;
const TAP_RAD = (TAP_ANGLE * Math.PI) / 180;
/** Width and height (in card widths) of the box a tapped card takes when turned by TAP_ANGLE. */
const TAPPED_WIDTH = Math.cos(TAP_RAD) + CARD_RATIO * Math.sin(TAP_RAD);
const TAPPED_HEIGHT = Math.sin(TAP_RAD) + CARD_RATIO * Math.cos(TAP_RAD);

export interface Slot {
  readonly card: CardState;
  /** Room the card takes, in card widths: a tapped card is turned slightly and needs a little more. */
  readonly width: number;
  /** Distance to the end of the previous slot in card widths (negative = covers it); null = a new pile starts. */
  readonly shift: number | null;
}

export interface BattlefieldRows {
  readonly creatures: readonly Slot[];
  readonly lands: readonly Slot[];
  readonly others: readonly Slot[];
}

export function battlefieldRows(cards: readonly CardState[], roles: ReadonlyMap<number, CombatRole>): BattlefieldRows {
  const ids = new Set(cards.map((c) => c.id));
  const byHost = new Map<number, CardState[]>();
  for (const c of cards) {
    if (c.attachedToId !== null && ids.has(c.attachedToId)) {
      byHost.set(c.attachedToId, [...(byHost.get(c.attachedToId) ?? []), c]);
    }
  }
  /** Attachments first, the host last (= on top). */
  const withAttachments = (card: CardState, depth = 0): CardState[] =>
    depth > 5 // guard against odd cycles
      ? [card]
      : [...(byHost.get(card.id) ?? []).flatMap((c) => withAttachments(c, depth + 1)), card];

  const piles = { creatures: [], lands: [], others: [] } as Record<keyof BattlefieldRows, CardState[][]>;
  const pileByKey = new Map<string, CardState[]>();
  for (const card of cards) {
    if (card.attachedToId !== null && ids.has(card.attachedToId)) continue; // shown with its host
    const row = piles[rowOf(card)];
    const key = byHost.has(card.id) || roles.has(card.id) ? null : pileKey(card);
    const pile = key === null ? undefined : pileByKey.get(key);
    if (pile) {
      pile.push(card);
      continue;
    }
    const next = withAttachments(card);
    if (key !== null) pileByKey.set(key, next);
    row.push(next);
  }
  return { creatures: slots(piles.creatures), lands: slots(piles.lands), others: slots(piles.others) };
}

function rowOf(card: CardState): keyof BattlefieldRows {
  // The gateway sends power only for creatures; a face-down permanent we may not see has no type at all.
  if (card.power !== null || card.typeLine === null) return "creatures";
  const types = card.typeLine.split(" - ")[0] ?? "";
  return /\bLand\b/.test(types) ? "lands" : "others";
}

/** Cards with the same key look the same and share a pile; null = always on its own. */
function pileKey(card: CardState): string | null {
  if (card.name === null || card.faceDown) return null;
  const { name, typeLine, text, power, toughness, loyalty, tapped, sick, token, damage, counters, keywords } = card;
  return JSON.stringify([
    name,
    typeLine,
    text,
    power,
    toughness,
    loyalty,
    tapped,
    sick,
    token,
    damage,
    Object.entries(counters).sort(),
    keywords,
  ]);
}

function slots(piles: readonly (readonly CardState[])[]): Slot[] {
  return piles.flatMap((pile) =>
    pile.map((card, i): Slot => {
      const below = pile[i - 1];
      const width = slotWidth(card);
      if (!below) return { card, width, shift: null };
      const strip = below.attachedToId === null ? PILE_STRIP : ATTACHED_STRIP;
      return { card, width, shift: strip - slotWidth(below) };
    }),
  );
}

function slotWidth(card: CardState): number {
  return card.tapped ? TAPPED_WIDTH : 1;
}

/** Widest card (px) with which all slots fit into the given space. */
export function fitCardWidth(slots: readonly Slot[], space: { width: number; height: number }, gap: number): number {
  const units = slots.reduce((sum, s) => sum + s.width + (s.shift ?? 0), 0);
  const gaps = slots.filter((s) => s.shift === null).length * gap;
  const byHeight = space.height / (slots.some((s) => s.card.tapped) ? TAPPED_HEIGHT : CARD_RATIO);
  return units === 0 ? byHeight : Math.min(byHeight, (space.width - gaps) / units);
}
