import { useEffect, useState } from "react";
import type { CardState } from "@forge-table/protocol";
import { cardImageUrl } from "../game/cardImages.ts";
import { CardBack, TextCardFace } from "./Card.tsx";
import { useCardImages } from "./CardImages.tsx";

/** Space between the pointer and the card (px), so the card does not cover what is being aimed at. */
const OFFSET = 16;

/**
 * A copy of the card being dragged, beside the pointer (the browser's own drag image is switched off in Card).
 * On the left or above the pointer where the window has no room for it. Appears with the first dragover, which
 * browsers send all the time during a drag, also while the mouse rests.
 */
export function DragGhost({ card }: { card: CardState }) {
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
  const toLeft = pointer.x > window.innerWidth * 0.8;
  const toTop = pointer.y > window.innerHeight * 0.7;
  return (
    <div
      className="drag-ghost"
      aria-hidden="true"
      style={{
        left: pointer.x + (toLeft ? -OFFSET : OFFSET),
        top: pointer.y + (toTop ? -OFFSET : OFFSET),
        transform: `translate(${toLeft ? "-100%" : "0"}, ${toTop ? "-100%" : "0"})`,
      }}
    >
      <div className={`card ${showBack ? "card--back" : ""} ${loaded ? "card--image" : ""}`}>
        {showBack ? <CardBack /> : !loaded && <TextCardFace card={card} />}
        {url !== null && (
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
