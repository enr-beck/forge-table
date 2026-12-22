import type { DeckToCheck } from "@forge-table/protocol";

/**
 * Deck text per checkDeckFormats message (phase 024). The gateway refuses messages over FT_MAX_MESSAGE_BYTES
 * (64 KiB by default); half of that leaves room for ids, JSON escapes and non-ASCII card names.
 */
export const MAX_CHECK_CHARS = 32_000;

/** FNV-1a over the text: a short, stable fingerprint, so a deck is asked again only when its list changes. */
export function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** What checkDeckFormats needs of a deck: a stable id (saved deck id, or e.g. `sample:<file>`) and its text list. */
export interface CheckableDeck {
  readonly id: string;
  readonly text: string;
}

/** Key of one version of a deck: its id plus a fingerprint of its text. Sent as the id in checkDeckFormats. */
export function legalityKey(deck: CheckableDeck): string {
  return `${deck.id}:${fingerprint(deck.text)}`;
}

/**
 * Splits the decks not asked yet (neither answered nor in `asked`) into checkDeckFormats batches of at most
 * MAX_CHECK_CHARS deck text each; a single larger deck gets a batch of its own.
 */
export function legalityBatches(
  decks: readonly CheckableDeck[],
  answered: Readonly<Record<string, unknown>>,
  asked: ReadonlySet<string>,
): DeckToCheck[][] {
  const batches: DeckToCheck[][] = [];
  let batch: DeckToCheck[] = [];
  let size = 0;
  for (const deck of decks) {
    const id = legalityKey(deck);
    if (id in answered || asked.has(id)) continue;
    if (batch.length > 0 && size + deck.text.length > MAX_CHECK_CHARS) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push({ id, deck: deck.text });
    size += deck.text.length;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}
