import type { DraftCard } from "@forge-table/protocol";
import type { DeckGuideTexts } from "./preconGuides.ts";
import type { SavedDeck } from "./deckStore.ts";
import { markedNames } from "./cardMentions.ts";
import { parseDeckText } from "./deckText.ts";

/**
 * Which card's artwork stands for a deck in the deck lists (phase 086): the commander, otherwise a card important for
 * the deck. Only a picture is chosen here; nothing about the deck or its cards depends on it.
 */

/** Words of deck names that say nothing about a card: small words, colours and the names of colour pairs and trios. */
const NO_HINT = new Set(
  (
    "the and for with from deck mono white blue black red green color colour colorless four five " +
    "azorius dimir rakdos gruul selesnya orzhov izzet golgari boros simic " +
    "bant esper grixis jund naya abzan jeskai sultai mardu temur"
  ).split(" "),
);

/** The telling words of a name; the set and year in brackets do not count. A plural counts as its singular. */
function words(name: string): string[] {
  return name
    .replace(/\[.*$/, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 3 && !NO_HINT.has(w))
    .map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
}

/** How many words of the deck's name the card's name shares. */
function sharedWords(deckName: string, cardName: string): number {
  const card = new Set(words(cardName));
  return new Set(words(deckName).filter((w) => card.has(w))).size;
}

/** The entry with the highest score, the first of equals; undefined for an empty list. */
function best<T>(items: readonly T[], score: (item: T) => number): T | undefined {
  let found: T | undefined;
  let top = -Infinity;
  for (const item of items) {
    const s = score(item);
    if (s > top) [found, top] = [item, s];
  }
  return found;
}

/**
 * The cards that may stand for a deck with a guide, best first (the caller takes the first one Forge knows): a
 * planeswalker deck is named after its card ("Teferi, Timeless Voyager"); otherwise the card marked in the guide that
 * shares most words with the deck's name, or else the first of its key cards.
 */
export function guideCards(deckName: string, guide: Pick<DeckGuideTexts, "plan" | "cards" | "tips">): string[] {
  const title = deckName.replace(/\s*\[.*$/, "");
  const marked = [...new Set([guide.cards, guide.plan, guide.tips].flatMap(markedNames))];
  const card = best(marked, (name) => sharedWords(deckName, name));
  return [...new Set([...(title.includes(",") ? [title] : []), ...(card === undefined ? [] : [card])])];
}

/** The first of the names Forge knows; null while an earlier one is not answered yet. */
export function firstKnown(
  names: readonly string[],
  cards: Readonly<Record<string, DraftCard>>,
  unknown: Readonly<Record<string, true>>,
): string | null {
  const name = names.find((n) => unknown[n.toLowerCase()] === undefined);
  return name !== undefined && cards[name.toLowerCase()] !== undefined ? name : null;
}

const RARITY = ["C", "U", "R", "M"];

/** The names whose cards decide a saved deck's picture: Forge is asked for them. */
export function savedArtNames(deck: Pick<SavedDeck, "text" | "art">): string[] {
  const list = parseDeckText(deck.text);
  const chosen = artInDeck(deck);
  if (chosen !== null) return [chosen];
  return (list.commander.length > 0 ? list.commander : list.main).map((c) => c.name);
}

/** The picture the player chose, as long as its card is still in the deck. */
function artInDeck(deck: Pick<SavedDeck, "text" | "art">): string | null {
  const wanted = deck.art?.toLowerCase();
  if (wanted === undefined) return null;
  const list = parseDeckText(deck.text);
  const all = [...list.commander, ...list.signature, ...list.main, ...list.sideboard];
  return all.find((c) => c.name.toLowerCase() === wanted)?.name ?? null;
}

/**
 * The cards shown for a saved deck: the chosen one, else its commanders, else the card that is no land and shares most
 * words with the deck's name; of equals the rarest, then the one Forge rates best for its set. Empty until Forge has answered.
 */
export function savedArt(
  deck: Pick<SavedDeck, "name" | "text" | "art">,
  cards: Readonly<Record<string, DraftCard>>,
): string[] {
  const chosen = artInDeck(deck);
  if (chosen !== null) return [chosen];
  const list = parseDeckText(deck.text);
  if (list.commander.length > 0) return list.commander.map((c) => c.name);
  const candidates = list.main.filter((c) => {
    const card = cards[c.name.toLowerCase()];
    return card !== undefined && card.imageKey !== null && !/\bLand\b/.test(card.typeLine);
  });
  const card = best(
    candidates,
    (c) => {
      const card = cards[c.name.toLowerCase()];
      return sharedWords(deck.name, c.name) * 10000 + RARITY.indexOf(card?.rarity ?? "") * 1000 + (card?.rating ?? 0);
    },
  );
  return card === undefined ? [] : [card.name];
}
