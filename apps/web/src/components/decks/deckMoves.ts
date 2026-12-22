import type { DeckSection } from "../../decks/deckText.ts";
import type { MessageKey } from "../../i18n/index.ts";

/**
 * Where the move buttons of a row or card send one copy: main deck ↔ sideboard, main deck ↔ commander (phase 039), main deck ↔
 * signature spell (phase 043, only offered once the deck has a commander).
 */
export const MOVES: Readonly<Record<DeckSection, readonly DeckSection[]>> = {
  main: ["sideboard", "commander", "signature"],
  sideboard: ["main"],
  commander: ["main"],
  signature: ["main"],
};

export const MOVE_LABELS: Readonly<Record<DeckSection, { label: MessageKey; short: MessageKey; mark: string }>> = {
  main: { label: "decks.toMain", short: "decks.toMainShort", mark: "→MD" },
  sideboard: { label: "decks.toSideboard", short: "decks.toSideboardShort", mark: "→SB" },
  commander: { label: "decks.toCommander", short: "decks.toCommanderShort", mark: "→C" },
  signature: { label: "decks.toSignature", short: "decks.toSignatureShort", mark: "→S" },
};
