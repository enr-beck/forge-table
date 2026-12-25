import type { DraftCard, LegalFormats, Precon, ServerMessage } from "@forge-table/protocol";

/** What Forge says about one saved deck (answer to checkDeckFormats): legal formats, colours, analysis and bracket. */
export type DeckFacts = Omit<LegalFormats, "id">;

/** Last answers to getDeckFormats, searchCards, checkDeck, checkDeckFormats and lookupCards. */
export interface DeckEditorState {
  readonly formats: readonly string[] | null;
  readonly search: Omit<Extract<ServerMessage, { type: "cardSearch" }>, "type"> | null;
  readonly check: Omit<Extract<ServerMessage, { type: "deckCheck" }>, "type"> | null;
  /** Every card seen in a search so far, by lower-case name: mana cost and preview for deck rows. */
  readonly known: Readonly<Record<string, DraftCard>>;
  /** Names Forge does not know (answer to lookupCards, phase 041), lower-case. */
  readonly unknown: Readonly<Record<string, true>>;
  /** Formats each saved deck is legal in and its colours, by legalityKey (deck id + text fingerprint); kept until reload. */
  readonly legality: Readonly<Record<string, DeckFacts>>;
  /** Forge's preconstructed decks (answer to getPrecons, phase 033); null until asked. */
  readonly precons: readonly Precon[] | null;
  /** Text lists of precons fetched so far (getPreconDeck), by precon id; null = the gateway does not know it. */
  readonly preconTexts: Readonly<Record<string, string | null>>;
  /** Last answer to loadDeckLink (phase 075). */
  readonly link: Omit<Extract<ServerMessage, { type: "deckFromLink" }>, "type"> | null;
}

export const EMPTY_EDITOR: DeckEditorState = {
  formats: null,
  search: null,
  check: null,
  known: {},
  unknown: {},
  legality: {},
  precons: null,
  preconTexts: {},
  link: null,
};

/** Forge's answers for the deck editor. */
export type DeckEditorMessage = Extract<
  ServerMessage,
  {
    type:
      | "cardSearch"
      | "cardLookup"
      | "deckFormats"
      | "deckCheck"
      | "deckLegality"
      | "deckFromLink"
      | "precons"
      | "preconDeck";
  }
>;

export function onDeckEditorMessage(editor: DeckEditorState, message: DeckEditorMessage): DeckEditorState {
  switch (message.type) {
    case "cardSearch": {
      const { type: _type, ...answer } = message;
      const known = { ...editor.known };
      for (const card of message.cards) known[card.name.toLowerCase()] = card;
      // The next cards of the same search (protocol 64) go after those already shown; a first part replaces them.
      // Next cards that do not fit (another search by now, or sent twice) are dropped.
      const before = editor.search;
      let search = answer.offset === 0 ? answer : before;
      if (answer.offset > 0 && before?.searchId === answer.searchId && before.cards.length === answer.offset) {
        search = { ...answer, offset: 0, cards: [...before.cards, ...answer.cards] };
      }
      return { ...editor, search, known };
    }
    case "cardLookup": {
      const known = { ...editor.known };
      const unknown = { ...editor.unknown };
      for (const { name, card } of message.cards) {
        if (card === null) {
          unknown[name.toLowerCase()] = true;
        } else {
          known[name.toLowerCase()] = card;
          known[card.name.toLowerCase()] = card;
        }
      }
      return { ...editor, known, unknown };
    }
    case "deckFormats":
      return { ...editor, formats: message.formats };
    case "deckCheck": {
      const { type: _type, ...check } = message;
      return { ...editor, check };
    }
    case "deckLegality": {
      const legality = { ...editor.legality };
      for (const { id, ...facts } of message.decks) legality[id] = facts;
      return { ...editor, legality };
    }
    case "deckFromLink": {
      const { type: _type, ...link } = message;
      return { ...editor, link };
    }
    case "precons":
      return { ...editor, precons: message.decks };
    case "preconDeck": {
      const preconTexts = { ...editor.preconTexts, [message.id]: message.deck };
      return { ...editor, preconTexts };
    }
  }
}
