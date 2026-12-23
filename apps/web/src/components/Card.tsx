import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { CardFace, CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { cardImageUrl } from "../game/cardImages.ts";
import { useCardImages } from "./CardImages.tsx";
import { CardNameBand, useCardNames } from "./CardNames.tsx";
import { loyaltyText, manaSymbols, powerToughness } from "../game/display.ts";
import { ManaCost, ManaText } from "./ManaCost.tsx";
import type { CardMark, CombatRole } from "../game/marks.ts";
import { useDropZone } from "./useDropZone.ts";
import { CardBack } from "./CardBack.tsx";
import { grabPoint, type Grab } from "../game/dragPlay.ts";
import { hasFlipSymbol } from "../game/cardFaces.ts";
import { KeywordIcons } from "./KeywordIcons.tsx";

/** A transparent pixel instead of the browser's drag image. Created early: it must be loaded when a drag starts. */
const NO_DRAG_IMAGE = new Image();
NO_DRAG_IMAGE.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

interface CardProps {
  readonly card: CardState;
  /** Omitted = not clickable (e.g. opponent hand cards, which the gateway cannot resolve). */
  readonly onClick?: (card: CardState) => void;
  /** Forge's prompt points at this card. */
  readonly highlighted?: boolean;
  readonly compact?: boolean;
  /** Highlight from Forge's selection (see game/marks.ts). */
  readonly mark?: CardMark | null;
  /** Shown darker and paler: Forge offers other cards right now, not this one (Marks.dimUnmarked). */
  readonly dimmed?: boolean;
  /** Attacking or blocking, from Forge's combat view. */
  readonly combatRole?: CombatRole | null;
  /** Set = the card can be dragged (native HTML drag & drop); called when a drag starts and ends. */
  readonly drag?: { readonly onStart: (card: CardState, grab: Grab) => void; readonly onEnd: () => void } | undefined;
  /** The card is being dragged (phase 045): hidden here while DragGhost carries it, its place stays free. */
  readonly lifted?: boolean;
  /** Just drawn and still flying in (DrawnCards): invisible here, but it can already be clicked. */
  readonly arriving?: boolean;
  /** Set = a dragged hand card may be dropped on this card (as its target). */
  readonly onDropHere?: (() => void) | undefined;
  /** A printed card outside a game (draft pack or pool): no badges for current P/T or loyalty. */
  readonly printed?: boolean;
}

/**
 * One card: frame, tapped rotation, overlays and click handling. The face is the card image from the gateway
 * (phase 009), our own face with only the artwork as an image (setting "Cards show"), or, as fallback, the text face: images switched off, no image known, still loading or failed.
 * Hidden cards – and face-down cards while images are on – show our own card back.
 * Hovering (or focusing) a card opens the large preview; a click on a card that has no action opens it too.
 */
export function Card({
  card,
  onClick,
  highlighted = false,
  compact = false,
  mark = null,
  dimmed = false,
  combatRole = null,
  drag,
  onDropHere,
  printed = false,
  lifted = false,
  arriving = false,
}: CardProps) {
  const t = useT();
  const names = useCardNames();
  const drop = useDropZone(onDropHere);
  const images = useCardImages();
  const url = images.enabled ? cardImageUrl(card, images.standardArt) : null;
  // Remember which URL loaded or failed, so a card that changes face (transform) starts over.
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // "Cards show: only the artwork": our own face with the artwork in it, instead of the image of the whole card.
  // Always from a regular printing (owner): Secret Lair, promo and showcase artworks often carry text or frames of
  // their own, which clash with our frame. "Standard card art" applies to whole cards only.
  const artUrl = images.enabled && images.style === "art" ? cardImageUrl(card, true, "art") : null;
  const tryImage = url !== null && artUrl === null && failedUrl !== url;
  const imageReady = tryImage && loadedUrl === url;
  const showBack = card.hidden || (images.enabled && card.faceDown);
  const classes = [
    "card",
    showBack ? "card--back" : "",
    imageReady ? "card--image" : "",
    card.tapped ? "card--tapped" : "",
    highlighted ? "card--highlighted" : "",
    compact ? "card--compact" : "",
    onClick ? "card--clickable" : "",
    mark ? `card--mark-${mark}` : "",
    dimmed ? "card--dimmed" : "",
    combatRole ? `card--${combatRole}` : "",
    drag ? "card--draggable" : "",
    drop.hover ? "card--drop-hover" : "",
    lifted ? "card--lifted" : "",
    arriving ? "card--arriving" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const label = card.hidden ? t("card.hidden") : names.of(card.name ?? "");
  const counters = Object.entries(card.counters).filter(([, n]) => n !== 0);
  const faceDownBack = showBack && !card.hidden;
  const hasBadges =
    combatRole !== null || card.tapped || card.sick || card.damage > 0 || counters.length > 0 || faceDownBack;
  // On an image or a card back the text face is gone, so current P/T and loyalty get their own badge
  // (they may differ from the printed values). Values come from Forge as they are.
  const statBadges = !printed && (imageReady || faceDownBack);
  const pt = statBadges ? powerToughness(card) : null;
  const loyalty = statBadges ? loyaltyText(card.loyalty) : null;

  // Large preview: on hover/focus, and on click for cards without an action of their own.
  const previewTarget = card.hidden ? null : { url: tryImage || artUrl !== null ? url : null, card };
  // A card that moved under the resting pointer after a click waits for the mouse to move.
  const waitsForMove = useRef(false);
  const preview = {
    onMouseEnter: (e: MouseEvent) => {
      waitsForMove.current = !images.hover(previewTarget, e);
    },
    onMouseMove: (e: MouseEvent) => {
      if (waitsForMove.current) waitsForMove.current = !images.hover(previewTarget, e);
    },
    onMouseLeave: () => {
      waitsForMove.current = false;
      images.preview(null);
    },
    onFocus: () => images.preview(previewTarget),
    onBlur: () => images.preview(null),
    // Right-click, the context menu key or a long press: the card large until closed (phase 048), never the
    // browser's menu. A hidden card opens nothing.
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      waitsForMove.current = false;
      if (previewTarget !== null) images.inspect(previewTarget);
    },
  };

  const content = (
    <>
      {showBack ? (
        <CardBack ownerId={card.ownerId} />
      ) : (
        <>
          {!imageReady && <TextCardFace card={card} artUrl={artUrl} />}
          {tryImage && (
            <img
              className={`card__image ${imageReady ? "card__image--ready" : ""}`}
              src={url}
              alt=""
              loading="lazy"
              draggable={false}
              onLoad={() => setLoadedUrl(url)}
              onError={() => setFailedUrl(url)}
            />
          )}
        </>
      )}
      {imageReady && <CardNameBand card={card} />}
      {!showBack && !printed && <KeywordIcons keywords={card.keywords} />}
      {hasFlipSymbol(card) && (
        <span className="card__flip" title={t("card.otherFace")} aria-label={t("card.otherFace")} role="img">
          <FlipIcon />
        </span>
      )}
      {(pt !== null || loyalty !== null) && (
        <div className="card__stats">
          {loyalty !== null && <span className="card__loyalty">{t("card.loyalty", { n: loyalty })}</span>}
          {pt !== null && <span className="card__pt">{pt}</span>}
        </div>
      )}
      {/* Own strip at the bottom edge (not over the text); on an image it sits over the art instead,
          so the artist and copyright line at the bottom stay visible (Scryfall's image guidelines). */}
      {hasBadges && (
        <div className="card__overlays">
          {faceDownBack && <span className="badge badge--tapped">{t("card.faceDown")}</span>}
          {combatRole && <span className={`badge badge--${combatRole}`}>{t(`card.${combatRole}`)}</span>}
          {card.tapped && <span className="badge badge--tapped">{t("card.tapped")}</span>}
          {card.sick && (
            <span className="badge badge--sick" title={t("card.sick")}>
              {t("card.sick")}
            </span>
          )}
          {card.damage > 0 && <span className="badge badge--damage">{t("card.damage", { n: card.damage })}</span>}
          {counters.map(([name, n]) => (
            <span key={name} className="badge badge--counter">
              {t.optional(`counter.${name.toLowerCase()}`, name)} ×{n}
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
        onClick={(e) => {
          // The click may take the card away; then no mouseleave comes and the preview would stay open.
          waitsForMove.current = false;
          images.closeOnClick(e);
          onClick(card);
        }}
        {...preview}
        draggable={drag ? true : undefined}
        onDragStart={
          drag &&
          ((e) => {
            // Firefox starts a drag only with data set; the id itself is kept by the caller.
            e.dataTransfer.setData("text/plain", String(card.id));
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setDragImage(NO_DRAG_IMAGE, 0, 0); // DragGhost shows the card instead
            images.preview(null);
            drag.onStart(card, grabPoint(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY));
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
      onClick={(e) => images.preview(previewTarget, e.clientX)}
      {...preview}
      {...drop.props}
    >
      {content}
    </div>
  );
}

/** Two arrows chasing each other: the card has a second face (phase 054). */
function FlipIcon() {
  return (
    <svg viewBox="0 0 16 16" width="100%" height="100%" aria-hidden="true">
      <path
        d="M3 7a5 5 0 0 1 9-3M13 9a5 5 0 0 1-9 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M12.5 1.5v3h-3M3.5 14.5v-3h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

const RARITY_NAMES: Readonly<Record<string, Parameters<ReturnType<typeof useT>>[0]>> = {
  L: "card.rarity.L",
  C: "card.rarity.C",
  U: "card.rarity.U",
  R: "card.rarity.R",
  M: "card.rarity.M",
  S: "card.rarity.S",
  T: "card.rarity.T",
};

/** Forge's rarity letters that get a colour of their own; L (basic land), T (token) and ? stay neutral. */
const RARITY_COLOURS = new Set(["C", "U", "R", "M", "S"]);

/**
 * Set code where a printed card has its set symbol (phase 060): a small label in the colour of the printing's
 * rarity, as Forge reports it. On narrow cards only a dot in that colour.
 */
function SetMark({ setCode, rarity }: { setCode: string | null; rarity: string | null }) {
  const t = useT();
  if (!setCode) return null;
  const coloured = rarity !== null && RARITY_COLOURS.has(rarity);
  const rarityKey = RARITY_NAMES[rarity ?? ""];
  const rarityName = rarityKey ? t(rarityKey) : null;
  const title = rarityName ? `${setCode} · ${rarityName}` : setCode;
  return (
    <span className={`set-mark ${coloured ? `set-mark--${rarity}` : ""}`} title={title} aria-label={title}>
      <span className="set-mark__code">{setCode}</span>
    </span>
  );
}

/**
 * The frame of the art face as on a printed card (CardState.frameColors from the gateway): one colour, gold (M), land
 * (L), colourless (C), or a hybrid card split into two or three colours side by side. Null (draft cards) keeps the
 * plain card colour. direction: the gradient's, "0deg" (bottom to top) for a turned split card.
 */
function frameStyle(frameColors: string | null, direction = "90deg"): CSSProperties | undefined {
  const c = (frameColors?.match(/[WUBRGMLC]/g) ?? []).map((letter) => `var(--color-frame-${letter.toLowerCase()})`);
  const frame =
    c.length === 1
      ? c[0]
      : c.length === 2
        ? `linear-gradient(${direction}, ${c[0]} 46%, ${c[1]} 54%)`
        : c.length === 3
          ? `linear-gradient(${direction}, ${c[0]} 30%, ${c[1]} 36% 64%, ${c[2]} 70%)`
          : undefined;
  // A custom property is not in React's CSSProperties type. --frame-accent: one plain colour of the frame (a
  // gradient cannot colour a scrollbar), for the text box's small scrollbar.
  return frame === undefined ? undefined : ({ "--frame": frame, "--frame-accent": c[0] } as CSSProperties);
}

/** The card's data from Forge as text; with artUrl the artwork between name and type, left out if it fails to load. */
export function TextCardFace({ card, artUrl = null }: { card: CardState; artUrl?: string | null }) {
  const t = useT();
  const names = useCardNames();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showArt = artUrl !== null && failedUrl !== artUrl;
  const pt = powerToughness(card);
  const loyalty = loyaltyText(card.loyalty);
  // Split and adventure cards (layout and parts from the gateway, as Forge's renderer tells them apart): each half
  // with its own name, cost and text, like on the printed card; a split card has no cost of its own.
  const [main, second] = card.layout !== null && card.parts.length === 2 ? card.parts : [];
  const split = card.layout === "split" && main !== undefined && second !== undefined;
  const adventure = card.layout === "adventure" && main !== undefined && second !== undefined;
  if (split) {
    return (
      <div
        className={`card__face card__face--split ${showArt ? "card__face--art" : ""}`}
        style={showArt ? frameStyle(card.frameColors, "0deg") : undefined}
      >
        {/* As printed: the halves side by side on a landscape card, turned a quarter to fit the upright frame. */}
        <div className="card__split">
          {[main, second].map((part, i) => (
            <div key={i} className="card__half" style={showArt ? frameStyle(part.frameColors) : undefined}>
              <div className="card__half-title">
                <span className="card__half-name">{names.of(part.name ?? "")}</span>
                <ManaCost cost={part.manaCost} />
              </div>
              {showArt && (
                // Scryfall's art crop of a split card holds both halves side by side: each shows its own half.
                <div className="card__split-art">
                  <img
                    className={`card__split-art-img card__split-art-img--${i === 0 ? "left" : "right"}`}
                    src={artUrl}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    onError={() => setFailedUrl(artUrl)}
                  />
                </div>
              )}
              <div className="card__half-type">
                <span className="card__type-line">{part.typeLine}</span>
                {i === 1 && <SetMark setCode={card.setCode} rarity={card.rarity} />}
              </div>
              <div className="card__text">
                <ManaText text={part.text ?? ""} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div
      className={`card__face ${showArt ? "card__face--art" : ""}`}
      style={showArt ? frameStyle(card.frameColors) : undefined}
    >
      <div className="card__title">
        <span className="card__name">{names.of(card.name ?? "")}</span>
        {manaSymbols(card.manaCost).length > 0 && <ManaCost cost={card.manaCost} />}
      </div>
      {showArt && (
        <img
          className="card__art"
          src={artUrl}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailedUrl(artUrl)}
        />
      )}
      {(card.typeLine || card.setCode) && (
        <div className="card__type">
          <span className="card__type-line">{card.typeLine}</span>
          <SetMark setCode={card.setCode} rarity={card.rarity} />
        </div>
      )}
      {/* Like on a printed card, the art face keeps its text box also without rules text. */}
      {adventure ? (
        <div className="card__halves card__halves--adventure">
          <CardHalf part={second} withType />
          <div className="card__text">
            <ManaText text={main.text ?? ""} />
          </div>
        </div>
      ) : (
        (card.text || showArt) && (
          <div className="card__text">
            <ManaText text={card.text ?? ""} />
          </div>
        )
      )}
      <div className="card__footer">
        {card.token && <span className="card__token">{t("card.token")}</span>}
        {card.faceDown && <span className="card__token">{t("card.faceDown")}</span>}
        {loyalty !== null && <span className="card__loyalty">{t("card.loyalty", { n: loyalty })}</span>}
        {pt !== null && <span className="card__pt">{pt}</span>}
      </div>
    </div>
  );
}

/** One half of a split or adventure card: its name and cost, for an adventure its type, and its text. */
function CardHalf({ part, withType = false }: { part: CardFace; withType?: boolean }) {
  const names = useCardNames();
  return (
    <div className="card__half" style={frameStyle(part.frameColors)}>
      <div className="card__half-title">
        <span className="card__half-name">{names.of(part.name ?? "")}</span>
        <ManaCost cost={part.manaCost} />
      </div>
      {withType && part.typeLine && <div className="card__half-type">{part.typeLine}</div>}
      <div className="card__text">
        <ManaText text={part.text ?? ""} />
      </div>
    </div>
  );
}
