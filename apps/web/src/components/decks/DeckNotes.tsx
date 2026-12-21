import type { SavedDeck } from "../../decks/deckStore.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { CardMentionText, useCardMentions } from "./CardMentionText.tsx";

/**
 * The player's own notes on a saved deck (phase 044), folded away; nothing is shown without any. The deck's card
 * names in them show the card on hover.
 */
export function DeckNotes({ deck }: { deck: SavedDeck }) {
  const t = useT();
  const notes = deck.notes?.trim() ?? "";
  const mentions = useCardMentions(deck.text);
  if (notes === "") return null;
  return (
    <details className="deck-why">
      <summary>{t("decks.notes")}</summary>
      <p className="deck-notes">
        <CardMentionText text={notes} mentions={mentions} />
      </p>
    </details>
  );
}
