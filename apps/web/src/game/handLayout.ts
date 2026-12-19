/** Height of a card divided by its width (63 × 88 mm). */
export const CARD_RATIO = 88 / 63;

export interface HandLayout {
  /** Cards per row. */
  readonly columns: number;
  /** Width of one card in px. */
  readonly cardWidth: number;
}

/**
 * The largest cards for `count` cards side by side and in rows within `width` × `height` px, `gap` px apart and
 * never wider than `maxWidth`: every number of columns is tried, the one with the widest card wins. On a tie fewer
 * rows win, then fewer columns, so that rows are evenly filled (4 + 3 rather than 5 + 2). Nothing overlaps and
 * nothing needs scrolling.
 */
export function handLayout(count: number, width: number, height: number, gap: number, maxWidth: number): HandLayout {
  let best: HandLayout = { columns: Math.max(1, count), cardWidth: 0 };
  let bestRows = 1;
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const byWidth = (width - gap * (columns - 1)) / columns;
    const byHeight = (height - gap * (rows - 1)) / rows / CARD_RATIO;
    const cardWidth = Math.max(0, Math.floor(Math.min(byWidth, byHeight, maxWidth)));
    if (cardWidth > best.cardWidth || (cardWidth === best.cardWidth && rows < bestRows)) {
      best = { columns, cardWidth };
      bestRows = rows;
    }
  }
  return best;
}
