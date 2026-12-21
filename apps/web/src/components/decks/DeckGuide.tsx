import type { DeckGuideTexts } from "../../decks/preconGuides.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { CardMentionText, useCardMentions, type DeckMentions } from "./CardMentionText.tsx";

/**
 * How to play a deck: the plan in one sentence, key cards and tips folded away. The card names marked in the texts
 * (`[[…]]`, see cardMentions.ts) show the card on hover; `mentions` only to share them with other texts of the deck.
 */
export function DeckGuide({ guide, mentions }: { guide: DeckGuideTexts; mentions?: DeckMentions | undefined }) {
  const t = useT();
  const own = useCardMentions();
  const m = mentions ?? own;
  return (
    <div className="deck-guide">
      <p>
        <CardMentionText text={guide.plan} mentions={m} />
      </p>
      <details className="deck-why">
        <summary>{t("samples.guide")}</summary>
        <ul className="deck-why__list">
          <li>
            <strong>{t("samples.guideCards")}</strong> <CardMentionText text={guide.cards} mentions={m} />
          </li>
          <li>
            <strong>{t("samples.guideTips")}</strong> <CardMentionText text={guide.tips} mentions={m} />
          </li>
        </ul>
      </details>
    </div>
  );
}
