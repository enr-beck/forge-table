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
  };
}

function wholeNumber(value: string | null): number | null {
  return value !== null && /^-?\d+$/.test(value) ? Number(value) : null;
}

/** Group order for showing a pool: the colours Forge reports, mono-coloured first, then multicoloured, then colourless. */
function colorGroup(colors: string): number {
  if (colors.length === 0) return 7;
  if (colors.length > 1) return 6;
  return LAND_COLORS.indexOf(colors as LandColor) + 1;
}

/** Pool indices sorted for display: by colour group, then by name. The indices themselves stay as the gateway sent them. */
export function sortedPoolIndices(pool: readonly DraftCard[]): number[] {
  return pool
    .map((_, i) => i)
    .sort((a, b) => {
      const ca = pool[a];
      const cb = pool[b];
      if (!ca || !cb) return 0;
      return colorGroup(ca.colors) - colorGroup(cb.colors) || ca.name.localeCompare(cb.name) || a - b;
    });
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
