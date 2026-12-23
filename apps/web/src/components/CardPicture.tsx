import { useState } from "react";
import type { CardState } from "@forge-table/protocol";
import { cardImageUrl } from "../game/cardImages.ts";
import { TextCardFace } from "./Card.tsx";
import { CardBack } from "./CardBack.tsx";
import { useCardImages } from "./CardImages.tsx";
import { CardNameBand } from "./CardNames.tsx";

/**
 * A card only to look at while it moves (DragGhost, DrawnCards): image, own face with the artwork, text or card back
 * as at the table, without clicks, preview and badges. `whole`: always the image of the whole card, also with the
 * setting "Cards show: only the artwork", as in the large preview.
 */
export function CardPicture({ card, whole = false }: { card: CardState; whole?: boolean }) {
  const images = useCardImages();
  const [loaded, setLoaded] = useState(false);
  const showBack = card.hidden || (images.enabled && card.faceDown);
  const url = images.enabled && !showBack ? cardImageUrl(card, images.standardArt) : null;
  const artUrl =
    images.enabled && images.style === "art" && !whole && !showBack
      ? cardImageUrl(card, images.standardArt, "art")
      : null;
  return (
    <div className={`card ${showBack ? "card--back" : ""} ${loaded ? "card--image" : ""}`}>
      {showBack ? <CardBack ownerId={card.ownerId} /> : !loaded && <TextCardFace card={card} artUrl={artUrl} />}
      {url !== null && artUrl === null && (
        <img
          className={`card__image ${loaded ? "card__image--ready" : ""}`}
          src={url}
          alt=""
          onLoad={() => setLoaded(true)}
        />
      )}
      {loaded && <CardNameBand card={card} />}
    </div>
  );
}
