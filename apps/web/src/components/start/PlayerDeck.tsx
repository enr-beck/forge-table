import { useId, useMemo } from "react";
import type { ClientMessage, GameMode } from "@forge-table/protocol";
import { deckKeyOf, useDeckRecords } from "../../decks/deckStats.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import type { DeckEditorState } from "../../game/reducer.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { DeckCommanderLine } from "../decks/Commanders.tsx";
import { DeckLinkField } from "../decks/DeckLinkField.tsx";
import { DeckNotes } from "../decks/DeckNotes.tsx";
import { DeckRecordLine } from "../decks/DeckRecordLine.tsx";
import { DeckSelect } from "../decks/DeckSelect.tsx";
import { DeckTextFacts } from "../decks/DeckTextFacts.tsx";
import { SampleDeckGuide } from "../decks/SampleDeckGuide.tsx";

/** The player's deck: choosing one, what is known about it, and its list to edit. */
export function PlayerDeck({
  deck,
  mode,
  savedDecks,
  editor,
  connected,
  onSend,
  onDeck,
  onColors,
  onShowCards,
  onChoosePrecon,
  onManageDecks,
}: {
  deck: string;
  mode: GameMode;
  savedDecks: readonly SavedDeck[];
  editor: DeckEditorState;
  connected: boolean;
  onSend: (message: ClientMessage) => void;
  onDeck: (text: string) => void;
  /** Forge's colours of the deck; null until Forge has answered. */
  onColors: (colors: string | null) => void;
  onShowCards: () => void;
  /** Opens the list of Forge's precons. */
  onChoosePrecon: () => void;
  onManageDecks: () => void;
}) {
  const t = useT();
  const id = useId();
  /** The sample deck in the deck field, as long as its text is unchanged. */
  const sample = sampleDecks.find((d) => d.text === deck);
  const ownDeck = savedDecks.find((d) => d.text === deck);
  const records = useDeckRecords();
  const deckKey = useMemo(() => deckKeyOf(deck, savedDecks), [deck, savedDecks]);
  return (
    <div className="field start__deck-text">
      <span className="field__label start__caps">{t("start.deckHeading")}</span>
      <div className="start__deck-pick">
        <DeckSelect
          deck={deck}
          saved={savedDecks}
          mode={mode}
          editor={editor}
          connected={connected}
          onSend={onSend}
          onPick={onDeck}
        />
        <button type="button" className="button" onClick={onShowCards}>
          {t("deckCards.show")}
        </button>
        <button type="button" className="button" disabled={!connected} onClick={onChoosePrecon}>
          {t("start.precons")}
        </button>
        <button type="button" className="button" onClick={onManageDecks}>
          {t("start.manageDecks")}
        </button>
      </div>
      <DeckCommanderLine text={deck} />
      {deckKey !== null && <DeckRecordLine record={records.get(deckKey)} />}
      {sample && <SampleDeckGuide id={sample.id} />}
      {ownDeck && <DeckNotes deck={ownDeck} />}
      <DeckTextFacts
        scope="player"
        text={deck}
        editor={editor}
        connected={connected}
        onSend={onSend}
        onColors={onColors}
      />
      <details className="start__deck-list">
        <summary>{t("start.deckEdit")}</summary>
        <DeckLinkField editor={editor} connected={connected} onSend={onSend} onDeck={(_name, text) => onDeck(text)} />
        <label className="field__label" htmlFor={`${id}-deck`}>
          {t("start.deck")}
        </label>
        <textarea
          id={`${id}-deck`}
          className="input deck-input"
          rows={12}
          value={deck}
          aria-describedby={`${id}-deck-hint`}
          onChange={(e) => onDeck(e.target.value)}
        />
        <span id={`${id}-deck-hint`} className="muted small">
          {t("start.deckHint")}
        </span>
      </details>
    </div>
  );
}
