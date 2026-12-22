import { useEffect, useState } from "react";
import type { CardState } from "@forge-table/protocol";
import { cardImageUrl } from "../game/cardImages.ts";
import { TextCardFace } from "./Card.tsx";
import { CardBack } from "./CardBack.tsx";
import { useCardImages } from "./CardImages.tsx";
import type { Grab } from "../game/dragPlay.ts";

/**
 * The card being dragged, under the pointer at the spot where it was grabbed (phase 045); the card itself is hidden
 * at its place meanwhile (Card `lifted`), and the browser's own drag image is switched off in Card. Half
 * transparent, so the target under it stays visible. Appears with the first dragover, which browsers send all the
 * time during a drag, also while the mouse rests.
 */
export function DragGhost({ card, grab }: { card: CardState; grab: Grab }) {
  const images = useCardImages();
  const [pointer, setPointer] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    // Capture phase: drop zones stop the event (useDropZone).
    const follow = (e: DragEvent) => setPointer({ x: e.clientX, y: e.clientY });
    window.addEventListener("dragover", follow, true);
    return () => window.removeEventListener("dragover", follow, true);
  }, []);
  if (pointer === null) return null;

  const showBack = card.hidden || (images.enabled && card.faceDown);
  const url = images.enabled && !showBack ? cardImageUrl(card, images.standardArt) : null;
  const artUrl =
    images.enabled && images.style === "art" && !showBack ? cardImageUrl(card, images.standardArt, "art") : null;
  return (
    <div
      className="drag-ghost"
      aria-hidden="true"
      style={{
        left: pointer.x,
        top: pointer.y,
        transform: `translate(${-grab.x * 100}%, ${-grab.y * 100}%)`,
      }}
    >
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
      </div>
    </div>
  );
}
