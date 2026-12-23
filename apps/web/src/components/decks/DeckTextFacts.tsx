import { useEffect, useMemo } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState, DeckFacts } from "../../game/reducer.ts";
import { MAX_CHECK_CHARS } from "../../decks/deckLegality.ts";
import { DeckColors, LegalFormats, WhyNotLegal } from "./DeckFacts.tsx";
import { useDeckFacts, useSettled } from "./useDeckFacts.ts";

/** How long typing must pause before a changed deck text is checked again. */
const SETTLE_MS = 600;

/**
 * Forge's colours, legal formats and the reasons for the others for a deck text being typed or picked (phase 038):
 * on the start page and in the deck editor. Asked once the text has not changed for a moment; nothing is shown
 * without a connection, for an empty text, or while the first answer is on its way; an older answer is dimmed.
 */
export function DeckTextFacts({
  scope,
  text,
  target = null,
  editor,
  connected,
  onSend,
  onColors,
  onFacts,
}: {
  /** Distinguishes the fields of one page, e.g. "player" and "ai". */
  scope: string;
  text: string;
  target?: string | null;
  editor: DeckEditorState;
  connected: boolean;
  onSend: (message: ClientMessage) => void;
  /** Forge's colours of the deck whenever an answer for the current text arrives (start page landscape). */
  onColors?: (colors: string) => void;
  /** What is shown here (undefined: nothing yet), for a view elsewhere on the page (deck editor's analysis). */
  onFacts?: (facts: DeckFacts | undefined) => void;
}) {
  const settled = useSettled(text, SETTLE_MS);
  const checkable = useMemo(
    () => (settled.trim() === "" || settled.length > MAX_CHECK_CHARS ? [] : [{ id: `typed:${scope}`, text: settled }]),
    [scope, settled],
  );
  const factsOf = useDeckFacts(checkable, editor, connected, onSend);
  // The answer for the text as it is now, if Forge was asked about it before (e.g. a deck picked again); otherwise
  // the last settled text's answer, dimmed until the new one arrives, so the line does not jump while typing.
  const current = text.trim() === "" ? undefined : factsOf({ id: `typed:${scope}`, text });
  const deck = checkable[0];
  const facts = current ?? (deck === undefined ? undefined : factsOf(deck));
  const colors = current?.colors;
  useEffect(() => {
    if (colors !== undefined) onColors?.(colors);
  }, [colors, onColors]);
  useEffect(() => onFacts?.(facts), [facts, onFacts]);
  if (facts === undefined) return null;
  const stale = current === undefined;
  return (
    <div className={stale ? "deck-text-facts deck-text-facts--stale" : "deck-text-facts"} aria-busy={stale}>
      <DeckColors colors={facts.colors} />
      <LegalFormats legal={facts.formats} target={target} />
      <WhyNotLegal facts={facts} target={target} />
    </div>
  );
}
