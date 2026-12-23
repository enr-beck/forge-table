import type { CardFlipState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { useCardNames } from "./CardNames.tsx";

/** How long the result stays on the table (ms). */
export const CARD_FLIP_MS = 4000;

/**
 * A card Forge flipped onto the battlefield (server message flipOntoBattlefield, phase 056; Chaos Orb, Falling
 * Star): how often it turned over and which cards it landed on, as Forge decided. GameTable decides when it comes
 * and goes.
 */
export function CardFlip({ flip }: { flip: CardFlipState }) {
  const t = useT();
  const cardNames = useCardNames();
  const card = cardNames.of(flip.cardName);
  const names = flip.hitNames.map((n) => (n !== null ? cardNames.of(n) : t("cardFlip.faceDown"))).join(", ");
  const text =
    flip.timesFlipped === 0
      ? t("cardFlip.noTurn", { card })
      : flip.hitNames.length === 0
        ? t("cardFlip.missed", { card, times: flip.timesFlipped })
        : t("cardFlip.landed", { card, times: flip.timesFlipped, names });
  return (
    <div className="chance-box card-flip" role="status">
      <div
        className={`card-flip__card ${flip.timesFlipped === 0 ? "" : "card-flip__card--turns"}`}
        aria-hidden="true"
      />
      <span className="chance-box__text">{text}</span>
    </div>
  );
}
