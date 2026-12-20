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
  /**
   * The lands as they take the most room while being tapped one by one. battlefieldLines chooses the number of
   * lines with them, so that tapping lands for mana never moves the cards to other lines.
   */
  readonly landsWidest: readonly Slot[];
}

export function battlefieldRows(cards: readonly CardState[], roles: ReadonlyMap<number, CombatRole>): BattlefieldRows {
  return { ...rowsOf(cards, roles), landsWidest: rowsOf(widestLands(cards), roles).lands };
}

/**
 * All lands tapped (a tapped card is wider), except one of each kind that is there more than once: a pile of equal
 * lands lies as two piles while only some of them are tapped. Does not depend on which lands are tapped now.
 */
function widestLands(cards: readonly CardState[]): CardState[] {
  const count = new Map<string, number>();
  return cards.map((c) => {
    if (rowOf(c) !== "lands") return c;
    const tapped = { ...c, tapped: true };
    const key = pileKey(tapped);
    if (key === null) return tapped;
    const n = (count.get(key) ?? 0) + 1;
    count.set(key, n);
    return n === 2 ? { ...c, tapped: false } : tapped;
  });
}

function rowsOf(
  cards: readonly CardState[],
  roles: ReadonlyMap<number, CombatRole>,
): Omit<BattlefieldRows, "landsWidest"> {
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

  const piles: Record<RowName, CardState[][]> = { creatures: [], lands: [], others: [] };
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

type RowName = "creatures" | "lands" | "others";

function rowOf(card: CardState): RowName {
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

/** One line of cards on a battlefield: groups side by side (e.g. lands and other permanents). */
export interface Line {
  /** "front" = creatures, next to the middle of the table; "back" = lands and other permanents. */
  readonly kind: "front" | "back";
  readonly groups: readonly (readonly Slot[])[];
  /** Height (px) the line asks for; the rest of the battlefield's height is shared out evenly. */
  readonly height: number;
}

export interface LineSpace {
  readonly width: number;
  readonly height: number;
  /** Width (px) covered at the end of the outermost line (your prompt box). */
  readonly outerCover: number;
  /** Space between two piles (px). */
  readonly gap: number;
  /** Room above and below the cards of a line for their highlight frames (px). */
  readonly frame: number;
  /** Smallest card width (px) that is still recognisable; below it a line scrolls. */
  readonly minCard: number;
}

/** Front lines get this much more height than back lines while both are short of height. */
const FRONT_WEIGHT = 1.15;
/** More lines only while the smallest cards of fewer lines would be narrower than this (px): above it, two lines read better. */
const COMFORTABLE_CARD = 46;
/** A layout with more lines is taken only if its smallest cards are at least this much larger. */
const MORE_LINES_GAIN = 1.1;
const MAX_FRONT_LINES = 3;

/**
 * Splits a battlefield into lines, from the middle of the table outwards. Normally two: creatures, then
 * lands and other permanents side by side. On a crowded board the creatures can take more lines and the
 * other permanents and lands one line each (lands outermost), if the smallest card would otherwise be
 * narrower than COMFORTABLE_CARD and gets clearly larger that way. The split is chosen for the widest the lands
 * get while they are tapped, the sizes are those of the cards as they lie. Display only.
 */
export function battlefieldLines(rows: BattlefieldRows, space: LineSpace): Line[] {
  const { front, landLines } = chooseSplit(rows, space);
  return sizeLines(splitRows(rows.creatures, rows.lands, rows.others, front, landLines), space).lines;
}

/** How a battlefield is cut: lines of creatures, and lines of lands (0 = one line together with the others). */
interface Split {
  readonly front: number;
  readonly landLines: number;
}

function chooseSplit(rows: BattlefieldRows, space: LineSpace): Split {
  const lands = rows.landsWidest;
  const frontMax = Math.max(1, Math.min(MAX_FRONT_LINES, piles(rows.creatures).length));
  const landOptions = [0];
  if (lands.length > 0 && rows.others.length > 0) landOptions.push(1);
  if (piles(lands).length > 1) landOptions.push(2);

  let best: Split & { count: number; score: number } = { front: 1, landLines: 0, count: 0, score: -1 };
  for (let front = 1; front <= frontMax; front++) {
    for (const landLines of landOptions) {
      const plan = sizeLines(splitRows(rows.creatures, lands, rows.others, front, landLines), space);
      const more = plan.lines.length - best.count;
      const better =
        best.score < 0 ||
        // Below the smallest size every gain counts: the line would scroll otherwise.
        (best.score < space.minCard && plan.score > best.score) ||
        (more > 0
          ? best.score < COMFORTABLE_CARD && plan.score > best.score * MORE_LINES_GAIN
          : more < 0
            ? plan.score >= COMFORTABLE_CARD || plan.score * MORE_LINES_GAIN >= best.score
            : plan.score > best.score);
      if (better) best = { front, landLines, count: plan.lines.length, score: plan.score };
    }
  }
  return best;
}

type Cut = Omit<Line, "height">;

/** The rows cut into lines, from the middle of the table outwards (lands outermost). */
function splitRows(
  creatures: readonly Slot[],
  lands: readonly Slot[],
  others: readonly Slot[],
  front: number,
  landLines: number,
): Cut[] {
  const lines: Cut[] = splitPiles(piles(creatures), front).map((slots) => ({ kind: "front", groups: [slots] }));
  if (landLines === 0) return [...lines, { kind: "back", groups: [lands, others] }];
  if (others.length > 0) lines.push({ kind: "back", groups: [others] });
  for (const slots of splitPiles(piles(lands), landLines)) lines.push({ kind: "back", groups: [slots] });
  return lines;
}

/**
 * Heights for the given lines: lines whose width limits their cards take only the height they need, the
 * others share the rest (front lines a little more). Score = width of the smallest cards.
 */
function sizeLines(lines: readonly Cut[], space: LineSpace): { lines: Line[]; score: number } {
  const info = lines.map((line, i) => {
    const slots = line.groups.flat();
    const cover = i === lines.length - 1 ? space.outerCover : 0;
    const cap =
      slots.length === 0
        ? Infinity
        : fitCardWidth(slots, { width: space.width - cover - space.gap, height: Infinity }, space.gap);
    const ratio = slots.some((s) => s.card.tapped) ? TAPPED_HEIGHT : CARD_RATIO;
    return { cap, ratio, weight: line.kind === "front" ? FRONT_WEIGHT : 1, empty: slots.length === 0 };
  });
  const widthOf = (l: (typeof info)[number], t: number) => Math.min(l.cap, l.weight * t);
  const heightAt = (t: number) => info.reduce((sum, l) => sum + widthOf(l, t) * l.ratio + space.frame, 0);
  // The largest common size at which all lines fit the height (bisection; heightAt grows with t).
  let low = 0;
  let high = space.height;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (heightAt(mid) <= space.height) low = mid;
    else high = mid;
  }
  const filled = info.filter((l) => !l.empty).map((l) => widthOf(l, low));
  return {
    lines: lines.map((line, i) => {
      const l = info[i];
      return { ...line, height: l ? widthOf(l, low) * l.ratio + space.frame : 0 };
    }),
    score: filled.length === 0 ? 0 : Math.min(...filled),
  };
}

/** The slots cut into piles (a pile starts at each slot without shift). */
function piles(slots: readonly Slot[]): Slot[][] {
  const result: Slot[][] = [];
  for (const slot of slots) {
    const last = result[result.length - 1];
    if (slot.shift === null || !last) result.push([slot]);
    else last.push(slot);
  }
  return result;
}

/** Piles in order, cut into n lines of about the same width. */
function splitPiles(pileList: readonly Slot[][], n: number): Slot[][] {
  const units = (pile: readonly Slot[]) => pile.reduce((sum, s) => sum + s.width + (s.shift ?? 0), 0);
  const total = pileList.reduce((sum, p) => sum + units(p), 0);
  const lines: Slot[][] = [];
  let line: Slot[] = [];
  let done = 0;
  for (const pile of pileList) {
    // Start the next line once this one has its share, as long as lines are left to start.
    if (line.length > 0 && lines.length < n - 1 && done + units(pile) / 2 > (total * (lines.length + 1)) / n) {
      lines.push(line);
      line = [];
    }
    line.push(...pile);
    done += units(pile);
  }
  lines.push(line);
  while (lines.length < n) lines.push([]);
  return lines;
}
