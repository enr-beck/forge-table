import { useCallback, useState } from "react";
import { loadDecks, saveDecks, type SavedDeck } from "../decks/deckStore.ts";

/** The decks saved in this browser (phase 016); `reload` reads them again after something else wrote them. */
export function useSavedDecks() {
  const [decks, setDecks] = useState<readonly SavedDeck[]>(loadDecks);
  const change = useCallback((change: (all: readonly SavedDeck[]) => readonly SavedDeck[]) => {
    setDecks((all) => {
      const next = change(all);
      saveDecks(next);
      return next;
    });
  }, []);
  const reload = useCallback(() => setDecks(loadDecks()), []);
  return { decks, change, reload };
}

export type SavedDecks = ReturnType<typeof useSavedDecks>;
