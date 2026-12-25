import { useId, useState } from "react";
import type { AiLevel, ClientMessage, GameMode } from "@forge-table/protocol";
import type { SavedDeck } from "../../decks/deckStore.ts";
import type { DeckEditorState } from "../../game/reducer.ts";
import { AI_LEVEL_KEY } from "../../game/startChoices.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import type { MessageKey } from "../../i18n/index.ts";
import { storedChoice, writeStored } from "../../net/storage.ts";
import { CommanderLine, DeckCommanderLine } from "../decks/Commanders.tsx";
import { DeckSelect } from "../decks/DeckSelect.tsx";
import { DeckTextFacts } from "../decks/DeckTextFacts.tsx";
import { FormatSelect } from "../decks/FormatSelect.tsx";
import { hasFixedDeck, type CommanderMode } from "../decks/modePrecons.ts";
import { TileIcon } from "../TileIcon.tsx";
import type { AiDeck, AiDeckSource } from "./useAiDeck.ts";

/**
 * What the AI plays by default in a mode with a commander: a Commander precon, or in the other modes a deck Forge
 * builds around a random commander of the format (phase 040, 043).
 */
const AI_DEFAULT_TEXT: Record<CommanderMode, MessageKey> = {
  commander: "start.aiDeckDefaultCommander",
  brawl: "start.aiDeckDefaultBrawl",
  oathbreaker: "start.aiDeckDefaultOathbreaker",
  tinyLeaders: "start.aiDeckDefaultTinyLeaders",
};

const AI_LEVELS: readonly AiLevel[] = ["normal", "hard", "hardest"];

/** Play the AI: how strong it is, what it plays (useAiDeck), and the start. */
export function AiTile({
  mode,
  ai,
  savedDecks,
  editor,
  connected,
  preconMissing,
  onSend,
  onNeedPrecons,
  onChoosePrecon,
  onPlay,
}: {
  mode: GameMode;
  ai: AiDeck;
  savedDecks: readonly SavedDeck[];
  editor: DeckEditorState;
  connected: boolean;
  /** The gateway did not know the last precon asked for. */
  preconMissing: boolean;
  onSend: (message: ClientMessage) => void;
  /** Forge's precons are needed now (usePrecons' needList). */
  onNeedPrecons: () => void;
  /** Opens the list of precons to pick one for the AI. */
  onChoosePrecon: () => void;
  /** Starts the game; deck null = the gateway chooses. */
  onPlay: (deck: string | null, level: AiLevel) => void;
}) {
  const t = useT();
  const id = useId();
  const [aiLevel, setAiLevel] = useState(() => storedChoice(AI_LEVEL_KEY, AI_LEVELS, "normal"));
  const play = () =>
    ai.draw((deck) => {
      writeStored("local", AI_LEVEL_KEY, aiLevel);
      onPlay(deck, aiLevel);
    });
  return (
    <section className="start__tile start__tile--main start__tile--ai">
      <h3 className="start__tile-title">
        <TileIcon kind="ai" />
        {t("start.ai")}
      </h3>
      <label className="field field--inline">
        <span className="field__label">{t("start.aiLevel")}</span>
        <select className="input" value={aiLevel} onChange={(e) => setAiLevel(e.target.value as AiLevel)}>
          {AI_LEVELS.map((level) => (
            <option key={level} value={level}>
              {t(`start.aiLevel.${level}`)}
            </option>
          ))}
        </select>
      </label>
      {aiLevel !== "normal" && <p className="muted">{t("start.aiLevelHint")}</p>}
      {ai.fixed ? (
        <p className="muted">{t("start.aiDeckFixed")}</p>
      ) : (
        <>
          <label className="field field--inline">
            <span className="field__label">{t("start.aiDeckSource")}</span>
            <select
              className="input"
              value={ai.source}
              onChange={(e) => {
                const source = e.target.value as AiDeckSource;
                ai.setSource(source);
                if (source === "precon" || source === "randomPrecon" || source === "favourite") onNeedPrecons();
              }}
            >
              <option value="default">{t("start.aiDeckSource.default")}</option>
              {ai.modeFormat === null && <option value="random">{t("start.aiDeckSource.random")}</option>}
              <option value="own">{t("start.aiDeckSource.own")}</option>
              <option value="precon">{t("start.aiDeckSource.precon")}</option>
              <option value="randomPrecon">{t("start.aiDeckSource.randomPrecon")}</option>
              <option value="favourite">{t("start.aiDeckSource.favourite")}</option>
            </select>
          </label>
          {ai.source === "precon" ? (
            <div className="field start__ai-precon">
              <span className="muted">
                {ai.precon === null ? t("start.aiPreconNone") : t("start.aiPrecon", { name: ai.precon.name })}
              </span>
              <button type="button" className="button" disabled={!connected} onClick={onChoosePrecon}>
                {t("start.aiPreconChoose")}
              </button>
              {ai.precon !== null && <CommanderLine names={ai.precon.commanders} />}
            </div>
          ) : ai.source === "randomPrecon" ? (
            <>
              {ai.modeFormat === null && (
                <label className="field field--inline">
                  <span className="field__label">{t("start.aiPreconFormat")}</span>
                  <FormatSelect
                    formats={editor.formats}
                    value={ai.preconFormat}
                    none={t("precons.allFormats")}
                    disabled={editor.formats === null}
                    onChange={ai.setPreconFormat}
                  />
                </label>
              )}
              <p className="muted">
                {ai.randomCount === null
                  ? t("precons.loading")
                  : ai.randomCount === 0
                    ? t("start.aiPreconRandomNone", { format: ai.randomFormat })
                    : t("start.aiPreconRandom", { count: ai.randomCount })}
              </p>
            </>
          ) : ai.source === "favourite" ? (
            <p className="muted">
              {ai.favouriteCount === 0
                ? t("start.aiDeckFavouriteNone")
                : t("start.aiDeckFavourite", { count: ai.favouriteCount })}
            </p>
          ) : ai.source === "own" ? (
            <div className="field start__ai-deck">
              <label className="field__label" htmlFor={`${id}-ai-deck`}>
                {t("start.aiDeck")}
              </label>
              <DeckSelect
                deck={ai.text}
                saved={savedDecks}
                mode={mode}
                editor={editor}
                connected={connected}
                onSend={onSend}
                onPick={ai.setText}
              />
              <DeckCommanderLine text={ai.text} />
              <textarea
                id={`${id}-ai-deck`}
                className="input deck-input"
                rows={8}
                value={ai.text}
                onChange={(e) => ai.setText(e.target.value)}
              />
              <DeckTextFacts scope="ai" text={ai.text} editor={editor} connected={connected} onSend={onSend} />
            </div>
          ) : (
            <p className="muted">
              {t(
                mode !== "constructed" && !hasFixedDeck(mode)
                  ? AI_DEFAULT_TEXT[mode]
                  : ai.source === "random"
                    ? "start.aiDeckRandom"
                    : "start.aiDeckDefault",
              )}
            </p>
          )}
        </>
      )}
      <div className="start__actions">
        <button
          type="button"
          className="button button--primary button--large"
          disabled={!connected || ai.unavailable}
          onClick={play}
        >
          {t("start.play")}
        </button>
        {preconMissing && <p className="modal__error">{t("precons.missing")}</p>}
      </div>
    </section>
  );
}
