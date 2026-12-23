import { useEffect, useMemo, useRef, useState } from "react";
import type { DraftCard } from "@forge-table/protocol";
import { cardImageUrl } from "../../game/cardImages.ts";
import { draftCardState } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { useCardImages } from "../CardImages.tsx";

/**
 * The artworks that stand for a deck in a deck list (deckArt.ts: its commanders, or a card important for it). The
 * caller asks Forge for the cards of all rows at once. Nothing with card images switched off.
 */
export function DeckArts({
  names,
  cards,
  onClick,
  onChoose,
}: {
  names: readonly string[];
  /** Forge's cards by lower-case name (useCardsByName). */
  cards: Readonly<Record<string, DraftCard>>;
  /** A click on an artwork; without it the click goes to the row around it. */
  onClick?: () => void;
  /** For the player's own decks: the artworks are a button that opens the choice of another one. */
  onChoose?: () => void;
}) {
  const t = useT();
  const images = useCardImages();
  if (!images.enabled) return null;
  const arts = names.map((name) => {
    const card = cards[name.toLowerCase()];
    return card && <DeckArt key={name} card={card} {...(onClick && { onClick })} />;
  });
  if (onChoose === undefined) return arts.length === 0 ? null : <div className="deck-arts">{arts}</div>;
  return (
    <button
      type="button"
      className="deck-arts deck-arts--choose"
      aria-label={t("deckArt.choose")}
      title={t("deckArt.choose")}
      onClick={onChoose}
    >
      {arts.length === 0 ? <span className="deck-art" /> : arts}
      <span className="deck-arts__pencil" aria-hidden="true">
        ✎
      </span>
    </button>
  );
}

/** One artwork, always from a regular printing as in Card.tsx; hovering it shows the whole card with its artist line
 * (not with preview = false: among many artworks to choose from the large card would cover the others). */
export function DeckArt({
  card,
  onClick,
  preview = true,
}: {
  card: DraftCard;
  onClick?: () => void;
  preview?: boolean;
}) {
  const images = useCardImages();
  // An artwork that disappears under the pointer (row opened, list filtered) gets no mouseleave: close its preview.
  const closePreview = useRef<(() => void) | null>(null);
  useEffect(() => () => closePreview.current?.(), []);
  const state = useMemo(() => draftCardState(card, 0), [card]);
  const art = cardImageUrl(state, true, "art");
  const [failed, setFailed] = useState<string | null>(null);
  if (art === null || failed === art) return null;
  const target = { url: cardImageUrl(state, images.standardArt), card: state };
  return (
    <img
      className="deck-art"
      src={art}
      alt=""
      loading="lazy"
      onError={() => setFailed(art)}
      onClick={onClick}
      onMouseEnter={(e) => {
        if (!preview) return;
        closePreview.current = () => images.preview(null);
        images.hover(target, e);
      }}
      onMouseLeave={() => {
        closePreview.current = null;
        images.preview(null);
      }}
    />
  );
}
