import type { ReactNode } from "react";

/** A group in a list of decks (phase 084): a heading with the number of decks that opens and closes it. */
export function DeckGroup({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="deck-group">
      <h3 className="deck-group__head">
        <button type="button" className="deck-group__toggle" aria-expanded={open} onClick={onToggle}>
          <span className="deck-group__arrow" aria-hidden="true">
            {open ? "▾" : "▸"}
          </span>
          {title} <span className="muted small">{count}</span>
        </button>
      </h3>
      {open && children}
    </section>
  );
}
