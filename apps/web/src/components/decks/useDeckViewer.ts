import { useCallback, useState } from "react";
import type { Precon } from "@forge-table/protocol";

/** The deck shown in DeckCardsDialog (phase 041); text as DeckCardsDialog's. */
export interface ViewedDeck {
  readonly title: string;
  readonly text: string | null | undefined;
}

/**
 * Which deck's cards are shown, if any. A precon's text is fetched first (usePrecons' fetchText): the dialog opens
 * at once and shows the cards when the text is there.
 */
export function useDeckViewer(fetchText: (id: string, done: (text: string | null) => void) => void) {
  const [viewing, setViewing] = useState<ViewedDeck | null>(null);
  const showText = useCallback((title: string, text: string) => setViewing({ title, text }), []);
  const showPrecon = useCallback(
    (precon: Precon) => {
      setViewing({ title: precon.name, text: undefined });
      fetchText(precon.id, (text) =>
        // Only if this precon is still the one waiting: another deck may have been opened meanwhile.
        setViewing((v) => (v !== null && v.title === precon.name && v.text === undefined ? { ...v, text } : v)),
      );
    },
    [fetchText],
  );
  const close = useCallback(() => setViewing(null), []);
  return { viewing, showText, showPrecon, close };
}
