import { useCallback, useEffect, useRef } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";

/**
 * Asking the gateway for Forge's precons (phase 032): the list (with Forge's formats for the filter) only when a
 * view needs it, and a deck's text list when one is picked. `fetchText` calls back once the text is there (at
 * once if it was fetched before); null = the gateway does not know the deck.
 */
export function usePrecons(editor: DeckEditorState, connected: boolean, onSend: (message: ClientMessage) => void) {
  // The caller's onSend may be a new function on every render; asking must not repeat then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);

  const asked = useRef(false);
  useEffect(() => {
    if (!connected) asked.current = false;
  }, [connected]);

  const needList = useCallback(() => {
    if (!connected || asked.current) return;
    asked.current = true;
    if (editor.precons === null) send.current({ type: "getPrecons" });
    if (editor.formats === null) send.current({ type: "getDeckFormats" });
  }, [connected, editor.precons, editor.formats]);

  const waiting = useRef(new Map<string, (text: string | null) => void>());
  const texts = useRef(editor.preconTexts);
  useEffect(() => {
    texts.current = editor.preconTexts;
    for (const [id, done] of waiting.current) {
      const text = editor.preconTexts[id];
      if (text === undefined) continue;
      waiting.current.delete(id);
      done(text);
    }
  }, [editor.preconTexts]);

  const fetchText = useCallback((id: string, done: (text: string | null) => void) => {
    const known = texts.current[id];
    if (known !== undefined) {
      done(known);
      return;
    }
    waiting.current.set(id, done);
    send.current({ type: "getPreconDeck", id });
  }, []);

  return { needList, fetchText };
}
