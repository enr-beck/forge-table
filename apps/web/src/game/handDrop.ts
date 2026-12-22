/**
 * Where a hand card dropped at `x` goes: the number of cards left of it. Only the visible part of each card counts,
 * from its left edge to the next card's: cards overlap in a full hand.
 */
export function insertionGap(cards: readonly { left: number; right: number }[], x: number): number {
  const gap = cards.findIndex(({ left, right }, i) => x < (left + Math.min(right, cards[i + 1]?.left ?? right)) / 2);
  return gap < 0 ? cards.length : gap;
}

/** The new position of the card at `from` when it is put into `gap`: Forge takes it out first, then inserts it. */
export function indexAfterMove(from: number, gap: number): number {
  return gap > from ? gap - 1 : gap;
}
