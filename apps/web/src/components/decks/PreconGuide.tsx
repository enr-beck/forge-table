import { useEffect, useState } from "react";
import type { Precon } from "@forge-table/protocol";
import { guideKey, loadPreconGuide, type DeckGuideTexts } from "../../decks/preconGuides.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { CardMentionText, useCardMentions } from "./CardMentionText.tsx";
import { DeckGuide } from "./DeckGuide.tsx";
import { useDeckLookup } from "./DeckLookup.tsx";
import { usePrecons } from "./usePrecons.ts";

/**
 * Forge's description of a precon and our guide on how to play it: for Forge's Commander decks (phase 044) and the
 * decks Forge does not ship (phase 085). Nothing is shown for a deck without either. Card names in both show the card on hover: marked in the guide, found
 * with the deck's list in Forge's description.
 */
export function PreconGuide({ precon }: { precon: Precon }) {
  const { locale } = useT();
  const [guide, setGuide] = useState<DeckGuideTexts | null>(null);
  const key = guideKey(precon);
  useEffect(() => {
    if (key === null) return;
    let current = true;
    loadPreconGuide(locale, key).then(
      (g) => current && setGuide(g),
      // The texts could not be loaded (connection lost): the deck can still be picked without them.
      () => current && setGuide(null),
    );
    return () => {
      current = false;
    };
  }, [locale, key]);

  const { editor, connected, send } = useDeckLookup();
  const { fetchText } = usePrecons(editor, connected, send);
  // Forge's description has no markup: its card names are found with the deck's list, fetched for that.
  const described = precon.description !== null;
  useEffect(() => {
    if (described && connected) fetchText(precon.id, () => {});
  }, [described, connected, fetchText, precon.id]);
  const mentions = useCardMentions(editor.preconTexts[precon.id]);

  return (
    <>
      {precon.description !== null && (
        <p className="precons__description">
          <CardMentionText text={precon.description} mentions={mentions} />
        </p>
      )}
      {guide && <DeckGuide guide={guide} />}
    </>
  );
}
