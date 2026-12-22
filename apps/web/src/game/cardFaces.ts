import type { CardState, KeywordState } from "@forge-table/protocol";

/**
 * The other face of a card (phase 054) as a card of its own, so the preview and the overlay can draw it like any
 * card: the back of a double-faced card, or the real card behind your own face-down card. Which face that is and
 * whether you may see it, the gateway decides (Forge's visibility); null when it sent none.
 */
export function otherFaceCard(card: CardState): CardState | null {
  const face = card.otherFace;
  if (face === null || card.hidden) return null;
  return {
    ...card,
    ...face,
    faceDown: false,
    tapped: false,
    sick: false,
    damage: 0,
    counters: {},
    otherFace: null,
    layout: null,
    parts: [],
    exiledCardIds: [],
    // Forge sends the current text only for the shown face; the other face shows its printed text.
    currentText: null,
  };
}

/**
 * Whether a card on the table gets the small flip symbol (phase 054): it has a second face you may see. Not for
 * face-down cards, which show their card back anyway.
 */
export function hasFlipSymbol(card: CardState): boolean {
  return !card.hidden && !card.faceDown && card.otherFace !== null;
}

/** The keywords of both faces, each title and text once, current face first (for the explanations beside). */
export function keywordsOfFaces(card: CardState | null, other: CardState | null): readonly KeywordState[] {
  const out: KeywordState[] = [];
  for (const k of [...(card?.keywords ?? []), ...(other?.keywords ?? [])]) {
    if (!out.some((o) => o.title === k.title && o.reminder === k.reminder)) out.push(k);
  }
  return out;
}
