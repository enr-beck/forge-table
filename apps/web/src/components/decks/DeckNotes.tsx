import type { SavedDeck } from "../../decks/deckStore.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** The player's own notes on a saved deck (phase 044), folded away; nothing is shown without any. */
export function DeckNotes({ deck }: { deck: SavedDeck }) {
  const t = useT();
  const notes = deck.notes?.trim() ?? "";
  if (notes === "") return null;
  return (
    <details className="deck-why">
      <summary>{t("decks.notes")}</summary>
      <p className="deck-notes">{notes}</p>
    </details>
  );
}
