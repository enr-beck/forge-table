import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CardState, ChooseRequest, ReplyValue } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { OptionLabel } from "./RequestDialog.tsx";

/** The card on the table this menu belongs to (same data-ref as Card and the arrows use). */
export function cardElement(cardId: number): Element | null {
  return document.querySelector(`[data-ref="card:${cardId}"]`);
}

/**
 * Forge asks which ability of a card to play (choose request with sourceId): the options appear as a
 * small menu right above that card instead of a modal. Options and their order are Forge's, the ones Forge
 * says the player cannot play now are greyed out (unplayable), costs show as mana symbols; with min 0
 * there is a cancel entry (empty answer), Escape does the same.
 */
export function CardChoiceMenu({
  request,
  anchor,
  cards,
  error,
  onReply,
}: {
  request: ChooseRequest;
  anchor: Element;
  cards: ReadonlyMap<number, CardState>;
  error: string | null;
  onReply: (value: ReplyValue) => void;
}) {
  const t = useT();
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; bottom: number } | null>(null);
  const canCancel = request.min === 0;

  // Above the card, kept inside the window; recomputed when the window changes size.
  useLayoutEffect(() => {
    const place = () => {
      const card = anchor.getBoundingClientRect();
      const width = menu.current?.offsetWidth ?? 0;
      const left = Math.max(4, Math.min(card.left, window.innerWidth - width - 4));
      setPosition({ left, bottom: Math.max(4, window.innerHeight - card.top + 4) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor]);

  useEffect(() => {
    menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, []);

  useEffect(() => {
    if (!canCancel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onReply({ kind: "indices", indices: [] });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCancel, onReply]);

  return (
    <div
      ref={menu}
      className="card-menu"
      role="menu"
      aria-label={request.text === "" ? t("dialog.defaultTitle") : t("dialog.cardMenu", { name: request.text })}
      style={position === null ? { visibility: "hidden" } : { left: position.left, bottom: position.bottom }}
    >
      {error !== null && (
        <p className="card-menu__error" role="alert">
          {t("dialog.invalid", { text: error })}
        </p>
      )}
      {request.options.map((option, index) => (
        <button
          key={index}
          type="button"
          role="menuitem"
          className="card-menu__item"
          // Forge's "playable" test said no (cost not affordable, no target): shown, but greyed out.
          disabled={request.unplayable.includes(index)}
          onClick={() => onReply({ kind: "indices", indices: [index] })}
        >
          <OptionLabel option={option} cards={cards} />
        </button>
      ))}
      {canCancel && (
        <button
          type="button"
          role="menuitem"
          className="card-menu__item card-menu__item--cancel"
          onClick={() => onReply({ kind: "indices", indices: [] })}
        >
          {t("dialog.cancel")}
        </button>
      )}
    </div>
  );
}
