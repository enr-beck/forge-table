import { useMemo } from "react";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { parseDeckText } from "../../decks/deckText.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { useCardNames } from "../CardNames.tsx";
import { Modal } from "../dialogs/Modal.tsx";
import { DeckArt } from "./DeckArts.tsx";
import { useCardsByName } from "./DeckLookup.tsx";

/** Chooses the picture of an own deck from the artworks of its cards (phase 086); null = chosen by itself again. */
export function DeckArtDialog({
  deck,
  shown,
  onPick,
  onClose,
}: {
  deck: SavedDeck;
  /** The cards shown for the deck now. */
  shown: readonly string[];
  onPick: (name: string | null) => void;
  onClose: () => void;
}) {
  const t = useT();
  const cardNames = useCardNames();
  const names = useMemo(() => {
    const list = parseDeckText(deck.text);
    const all = [...list.commander, ...list.signature, ...list.main, ...list.sideboard];
    return [...new Map(all.map((c) => [c.name.toLowerCase(), c.name])).values()];
  }, [deck.text]);
  const cards = useCardsByName(names);

  return (
    <Modal
      className="deck-cards"
      title={t("deckArt.title", { name: deck.name || t("decks.unnamed") })}
      closeLabel={t("deckCards.close")}
      onClose={onClose}
    >
      <div>
        <button
          type="button"
          className="button button--small"
          aria-pressed={deck.art === undefined}
          onClick={() => onPick(null)}
        >
          {t("deckArt.auto")}
        </button>{" "}
        <span className="muted small">{t("deckArt.autoHint")}</span>
      </div>
      <div className="choose-scroll">
        <div className="deck-art-choice">
          {names.map((name) => {
            const card = cards[name.toLowerCase()];
            // Only cards with a picture can be chosen.
            if (card === undefined || card.imageKey === null) return null;
            return (
              <button
                key={name}
                type="button"
                className="deck-art-choice__card"
                aria-pressed={shown.includes(name)}
                onClick={() => onPick(name)}
              >
                <DeckArt card={card} preview={false} />
                <span>{cardNames.of(name)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
