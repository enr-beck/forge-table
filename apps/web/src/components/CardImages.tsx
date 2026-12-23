import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CardState, KeywordState } from "@forge-table/protocol";
import { abilityWords, type AbilityWord } from "../game/abilityWords.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { TextCardFace } from "./Card.tsx";
import { CardNameBand, useCardNames } from "./CardNames.tsx";
import { ManaCost, ManaText } from "./ManaCost.tsx";
import { loyaltyText, manaSymbols, powerToughness } from "../game/display.ts";
import { cardImageUrl, type CardImageStyle } from "../game/cardImages.ts";
import { PREVIEW_DELAY_MS } from "../game/timings.ts";
import { keywordsOfFaces, otherFaceCard } from "../game/cardFaces.ts";
import { KeywordListIcon } from "./KeywordIcons.tsx";
import { textChanged } from "../game/cardText.ts";

/**
 * The "Card images" setting and the large card preview, shared by every card on the page.
 * Without a provider (e.g. in a test that renders one card), images are on and there is no preview.
 */
interface CardImagesValue {
  readonly enabled: boolean;
  /** The "Standard card art" setting: ask the gateway for regular printings (see cardImageUrl). */
  readonly standardArt: boolean;
  /** The "Cards show" setting: the whole card as a picture, or only the artwork. Not for the large preview. */
  readonly style: CardImageStyle;
  /** Show the large preview for this card (null hides it). x = pointer position, to pick the free side. */
  readonly preview: (target: PreviewTarget | null, x?: number) => void;
  /**
   * Like preview, for a card that came under the pointer. Returns false and does nothing while the
   * pointer still rests where closeOnClick left it (the card moved there, not the mouse).
   */
  readonly hover: (target: PreviewTarget | null, at: PointerPosition) => boolean;
  /** Closes the preview after a click on a card; hover stays off until the pointer moves. */
  readonly closeOnClick: (at: PointerPosition & { readonly detail: number }) => void;
  /**
   * Opens the card large in an overlay that stays until it is closed (right-click, phase 048); null closes it.
   * Replaces the hover preview while it is open.
   */
  readonly inspect: (target: PreviewTarget | null) => void;
}

interface PointerPosition {
  readonly clientX: number;
  readonly clientY: number;
}

export interface PreviewTarget {
  /** Image to show large; null = show the card's text face instead. */
  readonly url: string | null;
  readonly card: CardState | null;
}

const CardImagesContext = createContext<CardImagesValue>({
  enabled: true,
  standardArt: false,
  style: "full",
  preview: () => {},
  hover: () => true,
  closeOnClick: () => {},
  inspect: () => {},
});

export function useCardImages(): CardImagesValue {
  return useContext(CardImagesContext);
}

/** Pointer movement after a click that counts as moving on; less is the hand trembling on the button. */
export const PREVIEW_MOVE_PX = 4;

export function CardImagesProvider({
  enabled,
  standardArt = false,
  style = "full",
  previewDelay = PREVIEW_DELAY_MS,
  children,
}: {
  enabled: boolean;
  standardArt?: boolean;
  style?: CardImageStyle;
  /** Setting "Wait before the preview" (ms). */
  previewDelay?: number;
  children: ReactNode;
}) {
  const [shown, setShown] = useState<{ target: PreviewTarget; side: "left" | "right" } | null>(null);
  const [inspected, setInspected] = useState<PreviewTarget | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Where the pointer was at the last click on a card, until it moves away from there. */
  const clickedAt = useRef<PointerPosition | null>(null);
  const preview = useCallback(
    (target: PreviewTarget | null, x?: number) => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      if (target === null) {
        setShown(null);
        return;
      }
      clickedAt.current = null;
      // Open on the half of the screen the pointer is not on, so it never covers the card itself.
      const side = x !== undefined && x > window.innerWidth / 2 ? "left" : "right";
      timer.current = setTimeout(() => setShown({ target, side }), previewDelay);
    },
    [previewDelay],
  );
  const hover = useCallback(
    (target: PreviewTarget | null, at: PointerPosition) => {
      const from = clickedAt.current;
      if (from && Math.hypot(at.clientX - from.clientX, at.clientY - from.clientY) < PREVIEW_MOVE_PX) return false;
      preview(target, at.clientX);
      return true;
    },
    [preview],
  );
  const closeOnClick = useCallback(
    (at: PointerPosition & { readonly detail: number }) => {
      preview(null);
      // detail 0 = click by keyboard: there is no pointer position to wait for.
      clickedAt.current = at.detail === 0 ? null : { clientX: at.clientX, clientY: at.clientY };
    },
    [preview],
  );
  const inspect = useCallback(
    (target: PreviewTarget | null) => {
      preview(null);
      setInspected(target);
    },
    [preview],
  );
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const value = useMemo(
    () => ({ enabled, standardArt, style, preview, hover, closeOnClick, inspect }),
    [enabled, standardArt, style, preview, hover, closeOnClick, inspect],
  );
  return (
    <CardImagesContext.Provider value={value}>
      {children}
      {shown && !inspected && (
        <CardPreview target={shown.target} side={shown.side} enabled={enabled} standardArt={standardArt} />
      )}
      {inspected && (
        <CardOverlay
          target={inspected}
          enabled={enabled}
          standardArt={standardArt}
          onClose={() => setInspected(null)}
        />
      )}
    </CardImagesContext.Provider>
  );
}

/**
 * The large preview: the full, unaltered card image, or the text face while it loads or when there is none. A card
 * with a second face you may see (phase 054) shows it right beside, a little smaller, towards the middle.
 */
function CardPreview({
  target,
  side,
  enabled,
  standardArt,
}: {
  target: PreviewTarget;
  side: "left" | "right";
  enabled: boolean;
  standardArt: boolean;
}) {
  const t = useT();
  const other = target.card ? otherFaceCard(target.card) : null;
  if (target.url === null && target.card === null) return null;
  const words = [...abilityWords(target.card?.text ?? null), ...abilityWords(other?.text ?? null)].filter(
    (w, i, all) => all.findIndex((o) => o.id === w.id) === i,
  );
  return (
    <>
      <PreviewFace
        className={`card-preview card-preview--${side}`}
        label={t("preview.label")}
        url={enabled ? target.url : null}
        card={target.card}
      />
      {other && (
        <PreviewFace
          className={`card-preview card-preview--other card-preview--other-${side}`}
          label={t("preview.otherFace")}
          url={enabled ? cardImageUrl(other, standardArt) : null}
          card={other}
        />
      )}
      <KeywordList
        keywords={keywordsOfFaces(target.card, other)}
        words={words}
        side={side}
        besideOther={other !== null}
      />
    </>
  );
}

/** One face in the preview: the image once it has loaded, the text face before and without one. */
function PreviewFace({
  className,
  label,
  url: wantedUrl,
  card,
}: {
  className: string;
  label: string;
  url: string | null;
  card: CardState | null;
}) {
  const names = useCardNames();
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = failedUrl !== wantedUrl ? wantedUrl : null;
  const imageReady = url !== null && loadedUrl === url;
  return (
    <div className={className} role="tooltip" aria-label={label}>
      {!imageReady && card && (
        <div className="card card-preview__text">
          <TextCardFace card={card} />
        </div>
      )}
      {url !== null && (
        <img
          className={`card-preview__image ${imageReady ? "card-preview__image--ready" : ""}`}
          src={url}
          alt={names.of(card?.name ?? "")}
          onLoad={() => setLoadedUrl(url)}
          onError={() => setFailedUrl(url)}
        />
      )}
      {imageReady && card && <CardNameBand card={card} />}
    </div>
  );
}

/**
 * The card's keywords beside the preview, on the side towards the middle of the screen (phase 025).
 * Title and explanation are Forge's (English); only the heading is translated. After them the ability words of
 * the card's text (phase 046), explained from the language files.
 */
function KeywordList({
  keywords,
  words,
  side,
  besideOther,
}: {
  keywords: readonly KeywordState[];
  words: readonly AbilityWord[];
  side: "left" | "right";
  /** The preview shows a second face (phase 054): the list moves past it. */
  besideOther: boolean;
}) {
  const t = useT();
  if (keywords.length === 0 && words.length === 0) return null;
  return (
    <section
      className={`card-preview-keywords card-preview-keywords--${side} ${besideOther ? "card-preview-keywords--beside-other" : ""}`}
      aria-label={t("preview.keywords")}
    >
      <h2 className="card-preview-keywords__heading">{t("preview.keywords")}</h2>
      <KeywordEntries keywords={keywords} words={words} />
    </section>
  );
}

/** The keyword explanations themselves, beside the preview and in the overlay. */
function KeywordEntries({ keywords, words }: { keywords: readonly KeywordState[]; words: readonly AbilityWord[] }) {
  const t = useT();
  return (
    <dl className="card-preview-keywords__list">
      {keywords.map((k) => (
        <div key={k.title + "|" + k.reminder} className="card-preview-keywords__entry">
          <dt className="card-preview-keywords__title">
            <KeywordListIcon title={k.title} />
            <ManaText text={k.title} />
          </dt>
          {k.reminder !== "" && (
            <dd className="card-preview-keywords__reminder">
              <ManaText text={k.reminder} />
            </dd>
          )}
        </div>
      ))}
      {words.map((w) => (
        <div key={w.id} className="card-preview-keywords__entry">
          <dt className="card-preview-keywords__title">
            {w.title} <span className="card-preview-keywords__kind">{t("preview.abilityWord")}</span>
          </dt>
          <dd className="card-preview-keywords__reminder">{t(`abilityWord.${w.id}`)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The card large in an overlay (right-click, phase 048): the image, beside it the card's text as selectable text
 * (name, cost, type, rules text and printed P/T from Forge, as on the text face) and the keyword explanations.
 * A second face you may see (phase 054) follows below the first, with its own image and text.
 * Stays open until Escape, the close button or a click beside it.
 */
function CardOverlay({
  target,
  enabled,
  standardArt,
  onClose,
}: {
  target: PreviewTarget;
  enabled: boolean;
  standardArt: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const names = useCardNames();
  const closeButton = useRef<HTMLButtonElement>(null);
  const card = target.card;
  const other = card ? otherFaceCard(card) : null;
  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop card-overlay-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className={`card-overlay ${other ? "card-overlay--two-faces" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={card?.name ? names.of(card.name) : t("preview.label")}
      >
        <OverlayFace url={enabled ? target.url : null} card={card} currentText={card?.currentText ?? null} />
        {other && (
          <>
            <h2 className="card-overlay__other-heading">{t("preview.otherFace")}</h2>
            <OverlayFace url={enabled ? cardImageUrl(other, standardArt) : null} card={other} />
          </>
        )}
        <div className="modal__buttons card-overlay__buttons">
          <button ref={closeButton} type="button" className="button" onClick={onClose}>
            {t("overlay.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * One face in the overlay: image (or text face) and its text beside it. currentText is Forge's text of the face as
 * it is now (phase 056), given only for the shown face; when it differs from the printed text, the overlay shows it
 * and a switch to the printed text. The other face has only its printed text.
 */
function OverlayFace({
  url: wantedUrl,
  card,
  currentText = null,
}: {
  url: string | null;
  card: CardState | null;
  currentText?: string | null;
}) {
  const t = useT();
  const id = useId();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const names = useCardNames();
  const [printed, setPrinted] = useState(false);
  const url = failedUrl !== wantedUrl ? wantedUrl : null;
  const keywords = card?.keywords ?? [];
  const changed = card !== null && !card.hidden && textChanged(card.text, currentText);
  const shownText = changed && !printed ? currentText : (card?.text ?? null);
  const words = abilityWords(shownText);
  const pt = card ? powerToughness(card) : null;
  const loyalty = card ? loyaltyText(card.loyalty) : null;
  return (
    <div className="card-overlay__face">
      <div className="card-overlay__card">
        {url !== null ? (
          <img
            className="card-overlay__image"
            src={url}
            alt={names.of(card?.name ?? "")}
            onError={() => setFailedUrl(url)}
          />
        ) : (
          card && (
            <div className="card card-overlay__text-face">
              <TextCardFace card={card} />
            </div>
          )
        )}
      </div>
      <div className="card-overlay__info">
        {card && (
          <>
            <h2 className="card-overlay__name">
              <span>{names.of(card.name ?? "")}</span>
              {manaSymbols(card.manaCost).length > 0 && <ManaCost cost={card.manaCost} />}
            </h2>
            {card.typeLine && <p className="card-overlay__type">{card.typeLine}</p>}
            {changed && (
              <div className="segmented card-overlay__text-switch" role="radiogroup" aria-label={t("overlay.text")}>
                {[false, true].map((p) => (
                  <label key={String(p)} className="segmented__option">
                    <input type="radio" name={`${id}-text`} checked={printed === p} onChange={() => setPrinted(p)} />
                    <span>{t(p ? "overlay.textPrinted" : "overlay.textCurrent")}</span>
                  </label>
                ))}
              </div>
            )}
            {shownText ? (
              <p className="card-overlay__rules">
                <ManaText text={shownText} />
              </p>
            ) : (
              changed &&
              !printed && <p className="card-overlay__rules card-overlay__rules--none">{t("overlay.noAbilities")}</p>
            )}
            {(pt !== null || loyalty !== null) && (
              <p className="card-overlay__stats">
                {loyalty !== null && t("card.loyalty", { n: loyalty })}
                {pt}
              </p>
            )}
            {(keywords.length > 0 || words.length > 0) && (
              <section aria-label={t("preview.keywords")}>
                <h3 className="card-preview-keywords__heading">{t("preview.keywords")}</h3>
                <KeywordEntries keywords={keywords} words={words} />
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
