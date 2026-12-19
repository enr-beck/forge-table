import { useEffect, useRef, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState, DeckFacts } from "../../game/reducer.ts";
import { legalityBatches, legalityKey, type CheckableDeck } from "../../decks/deckLegality.ts";

/**
 * Asks Forge once per version of each deck for its legal formats, colours and the reasons it is not legal elsewhere
 * (checkDeckFormats, phases 024/035/038) and returns a lookup of the answers. `paused` holds the asking back (e.g.
 * while a deck is open in the editor, so only the saved version is asked). Without a connection nothing is known.
 */
export function useDeckFacts(
  decks: readonly CheckableDeck[],
  editor: DeckEditorState,
  connected: boolean,
  onSend: (message: ClientMessage) => void,
  paused = false,
): (deck: CheckableDeck) => DeckFacts | undefined {
  // The caller's onSend may be a new function on every render; asking must not restart then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);

  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!connected) {
      asked.current.clear();
      return;
    }
    if (paused) return;
    for (const batch of legalityBatches(decks, editor.legality, asked.current)) {
      for (const d of batch) asked.current.add(d.id);
      send.current({ type: "checkDeckFormats", decks: batch });
    }
  }, [connected, paused, decks, editor.legality]);

  return (deck) => (connected ? editor.legality[legalityKey(deck)] : undefined);
}

/** `value`, but only once it has not changed for `ms` milliseconds (for text typed into a deck field). */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms, setSettled]);
  return settled;
}
