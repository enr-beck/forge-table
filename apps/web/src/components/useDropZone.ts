import { useEffect, useState, type DragEvent } from "react";

/**
 * Makes an element a drop target for the hand card being dragged (native HTML drag & drop).
 * `onDrop` undefined = not a drop target right now. Spread `props` on the element; `hover` is true
 * while the card is over it. The innermost target wins (stopPropagation), e.g. a card on your battlefield.
 */
export function useDropZone(onDrop: (() => void) | undefined) {
  const [hover, setHover] = useState(false);
  const active = onDrop !== undefined;
  useEffect(() => {
    if (!active) setHover(false);
  }, [active]);
  const props = active
    ? {
        onDragOver: (e: DragEvent) => {
          e.preventDefault(); // allows the drop
          e.stopPropagation();
          e.dataTransfer.dropEffect = "move";
          setHover(true);
        },
        onDragLeave: (e: DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHover(false);
        },
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setHover(false);
          onDrop();
        },
      }
    : {};
  return { props, hover };
}
