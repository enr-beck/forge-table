import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CardState, KeywordState } from "@forge-table/protocol";
import { abilityWords, type AbilityWord } from "../game/abilityWords.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { TextCardFace } from "./Card.tsx";
import { ManaText } from "./ManaCost.tsx";

/**
 * The "Card images" setting and the large card preview, shared by every card on the page.
 * Without a provider (e.g. in a test that renders one card), images are on and there is no preview.
 */
interface CardImagesValue {
  readonly enabled: boolean;
  /** The "Standard card art" setting: ask the gateway for regular printings (see cardImageUrl). */
  readonly standardArt: boolean;
  /** Show the large preview for this card (null hides it). x = pointer position, to pick the free side. */
  readonly preview: (target: PreviewTarget | null, x?: number) => void;
  /**
   * Like preview, for a card that came under the pointer. Returns false and does nothing while the
   * pointer still rests where closeOnClick left it (the card moved there, not the mouse).
   */
  readonly hover: (target: PreviewTarget | null, at: PointerPosition) => boolean;
  /** Closes the preview after a click on a card; hover stays off until the pointer moves. */
  readonly closeOnClick: (at: PointerPosition & { readonly detail: number }) => void;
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
  preview: () => {},
  hover: () => true,
  closeOnClick: () => {},
});

export function useCardImages(): CardImagesValue {
  return useContext(CardImagesContext);
}

/** Delay before the preview opens, so that moving the mouse across the table does not flash previews. */
export const PREVIEW_DELAY_MS = 350;
/** Pointer movement after a click that counts as moving on; less is the hand trembling on the button. */
export const PREVIEW_MOVE_PX = 4;

export function CardImagesProvider({
  enabled,
  standardArt = false,
  children,
}: {
  enabled: boolean;
  standardArt?: boolean;
  children: ReactNode;
}) {
  const [shown, setShown] = useState<{ target: PreviewTarget; side: "left" | "right" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Where the pointer was at the last click on a card, until it moves away from there. */
  const clickedAt = useRef<PointerPosition | null>(null);
  const preview = useCallback((target: PreviewTarget | null, x?: number) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    if (target === null) {
      setShown(null);
      return;
    }
    clickedAt.current = null;
    // Open on the half of the screen the pointer is not on, so it never covers the card itself.
    const side = x !== undefined && x > window.innerWidth / 2 ? "left" : "right";
    timer.current = setTimeout(() => setShown({ target, side }), PREVIEW_DELAY_MS);
  }, []);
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
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const value = useMemo(
    () => ({ enabled, standardArt, preview, hover, closeOnClick }),
    [enabled, standardArt, preview, hover, closeOnClick],
  );
  return (
    <CardImagesContext.Provider value={value}>
      {children}
      {shown && <CardPreview target={shown.target} side={shown.side} enabled={enabled} />}
    </CardImagesContext.Provider>
  );
}

/** The large preview: the full, unaltered card image, or the text face while it loads or when there is none. */
function CardPreview({ target, side, enabled }: { target: PreviewTarget; side: "left" | "right"; enabled: boolean }) {
  const t = useT();
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = enabled && failedUrl !== target.url ? target.url : null;
  const imageReady = url !== null && loadedUrl === url;
  if (url === null && target.card === null) return null;
  return (
    <>
      <div className={`card-preview card-preview--${side}`} role="tooltip" aria-label={t("preview.label")}>
        {!imageReady && target.card && (
          <div className="card card-preview__text">
            <TextCardFace card={target.card} />
          </div>
        )}
        {url !== null && (
          <img
            className={`card-preview__image ${imageReady ? "card-preview__image--ready" : ""}`}
            src={url}
            alt={target.card?.name ?? ""}
            onLoad={() => setLoadedUrl(url)}
            onError={() => setFailedUrl(url)}
          />
        )}
      </div>
      <KeywordList keywords={target.card?.keywords ?? []} words={abilityWords(target.card?.text ?? null)} side={side} />
    </>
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
}: {
  keywords: readonly KeywordState[];
  words: readonly AbilityWord[];
  side: "left" | "right";
}) {
  const t = useT();
  if (keywords.length === 0 && words.length === 0) return null;
  return (
    <section className={`card-preview-keywords card-preview-keywords--${side}`} aria-label={t("preview.keywords")}>
      <h2 className="card-preview-keywords__heading">{t("preview.keywords")}</h2>
      <dl className="card-preview-keywords__list">
        {keywords.map((k) => (
          <div key={k.title + "|" + k.reminder} className="card-preview-keywords__entry">
            <dt className="card-preview-keywords__title">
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
    </section>
  );
}
