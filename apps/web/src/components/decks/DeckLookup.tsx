import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { ClientMessage, DraftCard } from "@forge-table/protocol";
import { initialState, type DeckEditorState } from "../../game/reducer.ts";
import { namesToLookUp } from "../../decks/deckCards.ts";

/**
 * The gateway's deck answers and the way to ask for more, for components deep in the deck dialogs that would
 * otherwise need editor, connected and onSend passed through every level (card names in deck guides). Without a
 * provider (e.g. in a test) nothing is known and nothing is asked.
 */
interface DeckLookupValue {
  readonly editor: DeckEditorState;
  readonly connected: boolean;
  readonly send: (message: ClientMessage) => void;
}

const DeckLookupContext = createContext<DeckLookupValue>({
  editor: initialState.deckEditor,
  connected: false,
  send: () => {},
});

export function DeckLookupProvider({
  editor,
  connected,
  send,
  children,
}: DeckLookupValue & { children: ReactNode }) {
  const value = useMemo(() => ({ editor, connected, send }), [editor, connected, send]);
  return <DeckLookupContext.Provider value={value}>{children}</DeckLookupContext.Provider>;
}

export function useDeckLookup(): DeckLookupValue {
  return useContext(DeckLookupContext);
}

/** Names in one lookupCards message at most: many saved decks at once would exceed the gateway's message size. */
const MAX_NAMES = 1000;

/**
 * Forge's cards for the given names (lookupCards, as DeckCardsDialog asks), by lower-case name. Names not answered
 * yet are asked for once per connection; until the answer arrives they are missing from the result.
 */
export function useCardsByName(names: readonly string[]): Readonly<Record<string, DraftCard>> {
  const { editor, connected, send } = useDeckLookup();
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!connected) {
      asked.current.clear();
      return;
    }
    const missing = namesToLookUp(
      names.map((name) => ({ name, count: 1 })),
      editor.known,
      editor.unknown,
    ).filter((n) => !asked.current.has(n.toLowerCase()));
    if (missing.length === 0) return;
    for (const n of missing) asked.current.add(n.toLowerCase());
    for (let i = 0; i < missing.length; i += MAX_NAMES) {
      sendRef.current({ type: "lookupCards", names: missing.slice(i, i + MAX_NAMES) });
    }
  }, [names, connected, editor.known, editor.unknown]);
  return editor.known;
}
