import { useEffect } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { useLatest } from "../useLatest.ts";

/** Asks the gateway for Forge's formats if they are not known yet; they arrive in `editor.formats`. */
export function useDeckFormats(
  editor: DeckEditorState,
  connected: boolean,
  onSend: (message: ClientMessage) => void,
): void {
  const send = useLatest(onSend);
  useEffect(() => {
    if (connected && editor.formats === null) send.current({ type: "getDeckFormats" });
  }, [connected, editor.formats, send]);
}
