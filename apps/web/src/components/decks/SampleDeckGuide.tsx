import { guideCards } from "../../decks/deckArt.ts";
import type { SampleDeck } from "../../decks/sampleDecks.ts";
import type { Translator } from "../../i18n/I18nContext.tsx";
import { useT } from "../../i18n/I18nContext.tsx";
import { DeckGuide } from "./DeckGuide.tsx";

/** The cards that may stand for a sample deck in a list, from its guide (guideCards). */
export function sampleArtNames(t: Translator, deck: Pick<SampleDeck, "id" | "name">): string[] {
  const part = (name: string) => t.optional(`samples.guide.${deck.id}.${name}`, "");
  return guideCards(deck.name, { plan: part("plan"), cards: part("cards"), tips: part("tips") });
}

/**
 * How to play a sample deck. The texts are in the language files under `samples.guide.<deck id>.…`, card names
 * marked with `[[…]]`; nothing is shown for a deck without them.
 */
export function SampleDeckGuide({ id }: { id: string }) {
  const t = useT();
  const part = (name: string) => t.optional(`samples.guide.${id}.${name}`, "");
  if (part("plan") === "") return null;
  return <DeckGuide guide={{ plan: part("plan"), cards: part("cards"), tips: part("tips") }} />;
}
