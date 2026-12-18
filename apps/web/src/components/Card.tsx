import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { loyaltyText, manaSymbols, powerToughness } from "../game/display.ts";
import { ManaCost } from "./ManaCost.tsx";
import type { CardMark, CombatRole } from "../game/marks.ts";
import { useDropZone } from "./useDropZone.ts";

/**
 * Image URL for a card, or null to draw a text card.
 * Phase 006 (images) only needs to implement this – e.g. from `card.setCode` and `card.name` –
 * plus `ImageCardFace`; frame, rotation, overlays and clicks stay as they are.
 */
export function cardImageUrl(_card: CardState): string | null {
  return null;
}

interface CardProps {
  readonly card: CardState;
  /** Omitted = not clickable (e.g. opponent hand cards, which the gateway cannot resolve). */
  readonly onClick?: (card: CardState) => void;
  /** Forge's prompt points at this card. */
  readonly highlighted?: boolean;
  /** Attached to the previous card in the row (aura, equipment). */
  readonly attached?: boolean;
  readonly compact?: boolean;
  /** Highlight from Forge's selection (see game/marks.ts). */
  readonly mark?: CardMark | null;
  /** Attacking or blocking, from Forge's combat view. */
  readonly combatRole?: CombatRole | null;
  /** Set = the card can be dragged (native HTML drag & drop); called when a drag starts and ends. */
  readonly drag?: { readonly onStart: (card: CardState) => void; readonly onEnd: () => void } | undefined;
  /** Set = a dragged hand card may be dropped on this card (as its target). */
  readonly onDropHere?: (() => void) | undefined;
}

/** One card: frame, tapped rotation, overlays and click handling. The face is a text or (later) image face. */
export function Card({
  card,
  onClick,
  highlighted = false,
  attached = false,
  compact = false,
  mark = null,
  combatRole = null,
  drag,
  onDropHere,
}: CardProps) {
  const t = useT();
  const drop = useDropZone(onDropHere);
  const classes = [
    "card",
    card.hidden ? "card--back" : "",
    card.tapped ? "card--tapped" : "",
    highlighted ? "card--highlighted" : "",
    attached ? "card--attached" : "",
    compact ? "card--compact" : "",
    onClick ? "card--clickable" : "",
    mark ? `card--mark-${mark}` : "",
    combatRole ? `card--${combatRole}` : "",
    drag ? "card--draggable" : "",
    drop.hover ? "card--drop-hover" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const label = card.hidden ? t("card.hidden") : (card.name ?? "");
  const imageUrl = card.hidden ? null : cardImageUrl(card);
  const counters = Object.entries(card.counters).filter(([, n]) => n !== 0);
  const hasBadges = combatRole !== null || card.tapped || card.sick || card.damage > 0 || counters.length > 0;

  const content = (
    <>
      {card.hidden ? <CardBack /> : imageUrl ? <ImageCardFace url={imageUrl} card={card} /> : <TextCardFace card={card} />}
      {/* Own strip at the bottom edge (not over the text); only when there is something to show. */}
      {hasBadges && (
        <div className="card__overlays">
          {combatRole && <span className={`badge badge--${combatRole}`}>{t(`card.${combatRole}`)}</span>}
          {card.tapped && <span className="badge badge--tapped">{t("card.tapped")}</span>}
          {card.sick && <span className="badge badge--sick" title={t("card.sick")}>{t("card.sick")}</span>}
          {card.damage > 0 && <span className="badge badge--damage">{t("card.damage", { n: card.damage })}</span>}
          {counters.map(([name, n]) => (
            <span key={name} className="badge badge--counter">
              {name} ×{n}
            </span>
          ))}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        aria-label={label}
        data-card-id={card.id}
        data-ref={`card:${card.id}`}
        data-mark={mark ?? undefined}
        onClick={() => onClick(card)}
        draggable={drag ? true : undefined}
        onDragStart={
          drag &&
          ((e) => {
            // Firefox starts a drag only with data set; the id itself is kept by the caller.
            e.dataTransfer.setData("text/plain", String(card.id));
            e.dataTransfer.effectAllowed = "move";
            drag.onStart(card);
          })
        }
        onDragEnd={drag && (() => drag.onEnd())}
        {...drop.props}
      >
        {content}
      </button>
    );
  }
  return (
    <div
      className={classes}
      aria-label={label}
      data-card-id={card.id}
      data-ref={`card:${card.id}`}
      data-mark={mark ?? undefined}
      {...drop.props}
    >
      {content}
    </div>
  );
}

export function CardBack() {
  return <div className="card__back" aria-hidden="true" />;
}

export function TextCardFace({ card }: { card: CardState }) {
  const t = useT();
  const pt = powerToughness(card);
  const loyalty = loyaltyText(card.loyalty);
  return (
    <div className="card__face">
      <div className="card__title">
        <span className="card__name">{card.name}</span>
        {manaSymbols(card.manaCost).length > 0 && <ManaCost cost={card.manaCost} />}
      </div>
      {card.typeLine && <div className="card__type">{card.typeLine}</div>}
      {card.text && <div className="card__text">{card.text}</div>}
      <div className="card__footer">
        {card.token && <span className="card__token">{t("card.token")}</span>}
        {card.faceDown && <span className="card__token">{t("card.faceDown")}</span>}
        {loyalty !== null && <span className="card__loyalty">{t("card.loyalty", { n: loyalty })}</span>}
        {pt !== null && <span className="card__pt">{pt}</span>}
      </div>
    </div>
  );
}

/** Placeholder for phase 006; not used while `cardImageUrl` returns null. */
function ImageCardFace({ url, card }: { url: string; card: CardState }) {
  return <img className="card__image" src={url} alt={card.name ?? ""} loading="lazy" />;
}
