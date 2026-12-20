import { useEffect, useState } from "react";
import type { Precon } from "@forge-table/protocol";
import { loadPreconGuide, type DeckGuideTexts } from "../../decks/preconGuides.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { DeckGuide } from "./DeckGuide.tsx";

/** How to play one of Forge's Commander decks (phase 043); nothing is shown for a deck without a guide. */
export function PreconGuide({ precon }: { precon: Precon }) {
  const { locale } = useT();
  const [guide, setGuide] = useState<DeckGuideTexts | null>(null);
  // Only Commander decks have guides. Not by `source`: Forge lists some of them among its quest decks as well.
  const name = precon.commander ? precon.name : null;
  useEffect(() => {
    if (name === null) return;
    let current = true;
    loadPreconGuide(locale, name).then(
      (g) => current && setGuide(g),
      // The texts could not be loaded (connection lost): the deck can still be picked without them.
      () => current && setGuide(null),
    );
    return () => {
      current = false;
    };
  }, [locale, name]);
  return guide && <DeckGuide guide={guide} />;
}
