import type { DeckGuideTexts } from "../../decks/preconGuides.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** How to play a deck: the plan in one sentence, key cards and tips folded away. */
export function DeckGuide({ guide }: { guide: DeckGuideTexts }) {
  const t = useT();
  return (
    <div className="deck-guide">
      <p>{guide.plan}</p>
      <details className="deck-why">
        <summary>{t("samples.guide")}</summary>
        <ul className="deck-why__list">
          <li>
            <strong>{t("samples.guideCards")}</strong> {guide.cards}
          </li>
          <li>
            <strong>{t("samples.guideTips")}</strong> {guide.tips}
          </li>
        </ul>
      </details>
    </div>
  );
}
