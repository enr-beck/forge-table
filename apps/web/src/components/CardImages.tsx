import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CardState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { TextCardFace } from "./Card.tsx";

/**
 * The "Card images" setting and the large card preview, shared by every card on the page.
 * Without a provider (e.g. in a test that renders one card), images are on and there is no preview.
 */
interface CardImagesValue {
  readonly enabled: boolean;
  /** Show the large preview for this card (null hides it). x = pointer position, to pick the free side. */
  readonly preview: (target: PreviewTarget | null, x?: number) => void;
}

export interface PreviewTarget {
  /** Image to show large; null = show the card's text face instead. */
  readonly url: string | null;
  readonly card: CardState | null;
}

const CardImagesContext = createContext<CardImagesValue>({ enabled: true, preview: () => {} });

export function useCardImages(): CardImagesValue {
  return useContext(CardImagesContext);
}

/** Delay before the preview opens, so that moving the mouse across the table does not flash previews. */
export const PREVIEW_DELAY_MS = 350;

export function CardImagesProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [shown, setShown] = useState<{ target: PreviewTarget; side: "left" | "right" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preview = useCallback((target: PreviewTarget | null, x?: number) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    if (target === null) {
      setShown(null);
      return;
    }
    // Open on the half of the screen the pointer is not on, so it never covers the card itself.
    const side = x !== undefined && x > window.innerWidth / 2 ? "left" : "right";
    timer.current = setTimeout(() => setShown({ target, side }), PREVIEW_DELAY_MS);
  }, []);
  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);
  const value = useMemo(() => ({ enabled, preview }), [enabled, preview]);
  return (
    <CardImagesContext.Provider value={value}>
      {children}
      {shown && <CardPreview target={shown.target} side={shown.side} enabled={enabled} />}
    </CardImagesContext.Provider>
  );
}

/** The large preview: the full, unaltered card image, or the text face when there is no image. */
function CardPreview({ target, side, enabled }: { target: PreviewTarget; side: "left" | "right"; enabled: boolean }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const url = enabled && !failed ? target.url : null;
  if (url === null && target.card === null) return null;
  return (
    <div className={`card-preview card-preview--${side}`} role="tooltip" aria-label={t("preview.label")}>
      {url !== null ? (
        <img className="card-preview__image" src={url} alt={target.card?.name ?? ""} onError={() => setFailed(true)} />
      ) : (
        target.card && (
          <div className="card card-preview__text">
            <TextCardFace card={target.card} />
          </div>
        )
      )}
    </div>
  );
}

/** The header switch for the setting. */
export function CardImagesToggle({ enabled, onChange }: { enabled: boolean; onChange: (on: boolean) => void }) {
  const t = useT();
  return (
    <label className="setting" title={t("settings.cardImagesHint")}>
      <input type="checkbox" checked={enabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{t("settings.cardImages")}</span>
    </label>
  );
}
