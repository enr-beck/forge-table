import { createContext, useContext, type ReactNode } from "react";
import type { DraftCard } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";

/**
 * Card ratings in draft and sealed (phase 058): whether Forge's pick score is shown on the cards and whether
 * packs and pools are sorted by it. The score itself comes from the gateway (DraftCard.rating); nothing is
 * computed here. Both settings live in the table options, App provides them.
 */
export interface DraftRatings {
  readonly show: boolean;
  readonly sortByRating: boolean;
  readonly onSortByRating: (on: boolean) => void;
}

const DraftRatingsContext = createContext<DraftRatings>({
  show: false,
  sortByRating: false,
  onSortByRating: () => undefined,
});

export function DraftRatingsProvider({ value, children }: { value: DraftRatings; children: ReactNode }) {
  return <DraftRatingsContext.Provider value={value}>{children}</DraftRatingsContext.Provider>;
}

/** The settings as they apply: sorting by score only while scores are shown. */
export function useDraftRatings(): DraftRatings {
  const ratings = useContext(DraftRatingsContext);
  return ratings.show ? ratings : { ...ratings, sortByRating: false };
}

/** The score on a card (inside an element with position: relative); nothing if hidden or the card has none. */
export function RatingBadge({ card }: { card: DraftCard }) {
  const t = useT();
  const { show } = useDraftRatings();
  if (!show || card.rating === null || card.rating === undefined) return null;
  return (
    <span className="rating-badge" title={t("draft.ratingTitle", { n: card.rating })}>
      {card.rating}
    </span>
  );
}

/** Forge's pick tip on a pack card (phase 060): its place 1-3 among the cards Forge's AI would pick for you. */
export function PickTipBadge({ rank }: { rank: number }) {
  const t = useT();
  const { show } = useDraftRatings();
  if (!show || rank < 1) return null;
  return (
    <span className={`pick-tip pick-tip--${rank}`} title={t("draft.pickTipTitle", { n: rank })}>
      {rank}
    </span>
  );
}

/** "Sort: colour | score" above a pack or pool; only while scores are shown. */
export function RatingSortSwitch() {
  const t = useT();
  const { show, sortByRating, onSortByRating } = useDraftRatings();
  if (!show) return null;
  return (
    <div className="rating-sort" role="group" aria-label={t("draft.sortLabel")}>
      <span className="muted">{t("draft.sortLabel")}</span>
      {([false, true] as const).map((byRating) => (
        <button
          key={String(byRating)}
          type="button"
          className={`button button--small ${sortByRating === byRating ? "button--primary" : ""}`}
          aria-pressed={sortByRating === byRating}
          onClick={() => onSortByRating(byRating)}
        >
          {t(byRating ? "draft.sortRating" : "draft.sortColour")}
        </button>
      ))}
    </div>
  );
}
