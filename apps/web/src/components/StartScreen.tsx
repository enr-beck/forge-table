import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  AiLevel,
  ClientMessage,
  DraftLog,
  GameMode,
  Precon,
  PuzzleInfo,
  ScenarioInfo,
} from "@forge-table/protocol";
import defaultDeck from "../../../../decks/mono-red-chandra-ramp.txt?raw";
import { currentSampleText, randomSampleDeck, sampleDecks } from "../decks/sampleDecks.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { PuzzleBrowser } from "./PuzzleBrowser.tsx";
import { ScenarioList, scenarioLabel } from "./ScenarioBrowser.tsx";
import { StartSeason } from "./Season.tsx";
import { TileIcon } from "./TileIcon.tsx";
import { SingleLandscape } from "./SingleLandscape.tsx";
import { DeckLandscape } from "./TableBackground.tsx";
import { readSolved } from "../puzzles/puzzles.ts";
import { TUTORIAL_ID } from "../tutorial/steps.ts";
import type { MessageKey } from "../i18n/index.ts";
import { readStored, writeStored } from "../net/storage.ts";
import { parsePickLog } from "../game/replay.ts";
import type { SavedDeck } from "../decks/deckStore.ts";
import { randomPrecon } from "../decks/precons.ts";
import { isCommanderDeck } from "../decks/deckText.ts";
import type { DeckEditorState } from "../game/reducer.ts";
import { PreconBrowser } from "./decks/PreconBrowser.tsx";
import { MODE_FORMAT, hasFixedDeck, preconsForMode, type CommanderMode } from "./decks/modePrecons.ts";
import { usePrecons } from "./decks/usePrecons.ts";
import { DeckRecordLine } from "./decks/DeckRecordLine.tsx";
import { deckKeyOf, useDeckRecords } from "../decks/deckStats.ts";
import { DeckNotes } from "./decks/DeckNotes.tsx";
import { DeckLinkField } from "./decks/DeckLinkField.tsx";
import { CommanderLine, DeckCommanderLine } from "./decks/Commanders.tsx";
import { DeckSelect } from "./decks/DeckSelect.tsx";
import { SampleDeckGuide } from "./decks/SampleDeckGuide.tsx";
import { DeckTextFacts } from "./decks/DeckTextFacts.tsx";
import { DeckCardsDialog } from "./decks/DeckCardsDialog.tsx";
import { useDeckViewer } from "./decks/useDeckViewer.ts";
import { AI_LEVEL_KEY, DECK_KEY, NAME_KEY, PLAYERS_KEY } from "../game/startChoices.ts";
import { preconKey, randomItem, useFavourites } from "../decks/favourites.ts";

/** Modes with up to four players (phase 050); the gateway refuses more than two in the others. */
const MULTIPLAYER_MODES: ReadonlySet<GameMode> = new Set<GameMode>([
  "commander",
  "brawl",
  "oathbreaker",
  "momirBasic",
  "moJhoSto",
]);
const PLAYER_COUNTS = [2, 3, 4] as const;
const MODES: readonly GameMode[] = [
  "constructed",
  "commander",
  "brawl",
  "oathbreaker",
  "tinyLeaders",
  "momirBasic",
  "moJhoSto",
];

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

/** The AI level used last time in this browser. */
/** The number of players chosen last time in this browser (phase 050), 2 to 4. */
function storedPlayers(): number {
  const stored = Number(readStored("local", PLAYERS_KEY));
  return PLAYER_COUNTS.find((n) => n === stored) ?? 2;
}

function storedAiLevel(): AiLevel {
  const stored = readStored("local", AI_LEVEL_KEY);
  return AI_LEVELS.find((level) => level === stored) ?? "normal";
}

/** The deck used last time in this browser (a renamed sample deck under its current text), or the mono red sample deck. */
export function storedDeck(): string {
  const stored = readStored("local", DECK_KEY);
  return stored === null ? defaultDeck : currentSampleText(stored);
}

/**
 * Where the AI's deck comes from: the gateway's default, a random sample deck, the player's text, one of Forge's
 * precons picked by the player, a random precon legal in a chosen format (phase 033), or one of the player's
 * favourites at random (phase 045).
 */
type AiDeckSource = "default" | "random" | "own" | "precon" | "randomPrecon" | "favourite";

/** What the start page asks for: the room message plus the deck to send once the seat is ours. */
export interface StartRequest {
  readonly message: Extract<ClientMessage, { type: "createRoom" | "joinRoom" }>;
  readonly deck: string;
  /** vs AI: mark ready as soon as the deck is accepted, so the game starts right away. */
  readonly autoReady: boolean;
}

/**
 * Name and deck, then one of three ways in: play the AI, open a room for a friend, or join a
 * friend's room with the invite code. The gateway checks decks and codes.
 */
export function StartScreen({
  connected,
  mode,
  onMode,
  savedDecks,
  editor,
  onSend,
  onManageDecks,
  onStart,
  onWatch,
  onDraft,
  onReplay,
  puzzles = null,
  onPuzzle,
  scenario = null,
  onScenario,
  scenarios = null,
  onStartListed,
  onLoadProfile,
}: {
  connected: boolean;
  /** The chosen game mode (phase 039). The app keeps it while the page is open; a reload starts with Constructed. */
  mode: GameMode;
  onMode: (mode: GameMode) => void;
  /** The player's decks saved in this browser (phase 016). */
  savedDecks: readonly SavedDeck[];
  /** Forge's precons and formats as far as the gateway has sent them (phase 033). */
  editor: DeckEditorState;
  /** getPrecons, getDeckFormats and getPreconDeck. */
  onSend: (message: ClientMessage) => void;
  onManageDecks: () => void;
  onStart: (request: StartRequest) => void;
  /** Watch a friend's room with its code (phase 051). */
  onWatch: (code: string, playerName: string) => void;
  /** createDraft / joinDraft (phase 010). */
  onDraft: (message: Extract<ClientMessage, { type: "createDraft" | "joinDraft" }>) => void;
  /** A pick log file was opened (phase 015). */
  onReplay: (log: DraftLog) => void;
  /** Forge's puzzles as far as the gateway has sent them (phase 053); null = not asked yet. */
  puzzles?: readonly PuzzleInfo[] | null;
  /** Starts one of Forge's puzzles (phase 053); getPuzzles goes through onSend. */
  onPuzzle?: (message: Extract<ClientMessage, { type: "startPuzzle" }>) => void;
  /** The gateway's test scenario (phase 059, dev.sh --scenario), null on a normal gateway. */
  scenario?: ScenarioInfo | null;
  /** Starts that scenario against the AI. */
  onScenario?: (playerName: string) => void;
  /** The gateway's list of test scenarios (phase 066, dev.sh --scenarios); null = not here yet. */
  scenarios?: readonly ScenarioInfo[] | null;
  /** Starts one scenario of that list; missing = the gateway offers none. */
  onStartListed?: (playerName: string, scenario: string) => void;
  /** Opens the place to enter a personal code (phase 065); missing = this browser has one already. */
  onLoadProfile?: () => void;
}) {
  const t = useT();
  const id = useId();
  const [name, setName] = useState(() => readStored("local", NAME_KEY) ?? "");
  const [tutorialDone] = useState(() => readSolved().has(TUTORIAL_ID));
  const [draftCode, setDraftCode] = useState("");
  const draft = (message: Extract<ClientMessage, { type: "createDraft" | "joinDraft" }>) => {
    writeStored("local", NAME_KEY, name);
    onDraft(message);
  };
  const [deck, setDeck] = useState(storedDeck);
  /** Forge's colours of the chosen deck, for the landscape behind the title; null until Forge has answered. */
  const [deckColors, setDeckColors] = useState<string | null>(null);
  /** A mode with a commander: decks with a commander, the format Forge checks them against. */
  const modeFormat = mode === "constructed" || hasFixedDeck(mode) ? null : MODE_FORMAT[mode];
  /** Forge builds everybody's deck (Momir Basic, MoJhoSto): nothing to choose, for you or the AI. */
  const fixedDeck = hasFixedDeck(mode);
  const [aiDeckSource, setAiDeckSource] = useState<AiDeckSource>("default");
  const [aiDeck, setAiDeck] = useState("");
  const [aiLevel, setAiLevel] = useState(storedAiLevel);
  const [players, setPlayers] = useState(storedPlayers);
  /** Seats of a new room: the chosen number in modes with up to four players, else the gateway's two. */
  const seats = MULTIPLAYER_MODES.has(mode) ? players : null;
  const [code, setCode] = useState("");
  const { needList, fetchText } = usePrecons(editor, connected, onSend);
  const viewer = useDeckViewer(fetchText);
  const favourites = useFavourites();
  /** Which deck the precon dialog is choosing; null = closed. */
  const [browsing, setBrowsing] = useState<"player" | "ai" | null>(null);
  const [aiPrecon, setAiPrecon] = useState<Precon | null>(null);
  const [aiPreconFormat, setAiPreconFormat] = useState("");
  /** A random precon was drawn and its text is on its way: the game starts when it arrives. */
  const [drawing, setDrawing] = useState(false);
  const [preconMissing, setPreconMissing] = useState(false);

  /** The sample deck in the deck field, as long as its text is unchanged. */
  const sample = sampleDecks.find((d) => d.text === deck);
  const ownDeck = savedDecks.find((d) => d.text === deck);
  const records = useDeckRecords();
  const deckKey = useMemo(() => deckKeyOf(deck, savedDecks), [deck, savedDecks]);

  const start = (message: StartRequest["message"], autoReady: boolean) => {
    writeStored("local", NAME_KEY, name);
    writeStored("local", PLAYERS_KEY, String(players));
    writeStored("local", DECK_KEY, deck);
    onStart({ message, deck, autoReady });
  };

  /** The random deck is drawn per game and not shown: the AI's deck stays a surprise. */
  const chosenAiDeck = (): string | null => {
    if (fixedDeck) return null;
    if (aiDeckSource === "random") return modeFormat !== null ? null : (randomSampleDeck()?.text ?? null);
    return aiDeckSource === "own" || aiDeckSource === "precon" ? aiDeck : null;
  };

  const playAi = (deckText: string | null) => {
    writeStored("local", AI_LEVEL_KEY, aiLevel);
    start({ type: "createRoom", playerName: name, opponent: "ai", aiDeck: deckText, aiLevel, mode, seats }, true);
  };

  /** A random precon is drawn per game, like the random sample deck; which one stays a surprise. */
  const playAiWithRandomPrecon = () => {
    const precon = randomPrecon(modePrecons ?? [], randomFormat);
    if (precon === null) return;
    setDrawing(true);
    fetchText(precon.id, (text) => {
      setDrawing(false);
      if (text === null) setPreconMissing(true);
      else playAi(text);
    });
  };

  /** Like the random precon: drawn per game from the favourites that fit the mode, and not shown. */
  const playAiWithRandomFavourite = () => {
    const pick = randomItem(favouritePool);
    if (pick === undefined) return;
    if (pick.text !== null) {
      playAi(pick.text);
      return;
    }
    setDrawing(true);
    fetchText(pick.preconId, (text) => {
      setDrawing(false);
      if (text === null) setPreconMissing(true);
      else playAi(text);
    });
  };

  const pickPrecon = (precon: Precon) => {
    const target = browsing;
    setBrowsing(null);
    setPreconMissing(false);
    fetchText(precon.id, (text) => {
      if (text === null) {
        setPreconMissing(true);
        return;
      }
      if (target === "player") {
        setDeck(text);
      } else {
        setAiPrecon(precon);
        setAiDeck(text);
      }
    });
  };

  const modePrecons = preconsForMode(editor.precons, mode);
  /** In the modes with a commander the random deck is one Forge finds legal there; no other format to choose. */
  const randomFormat = modeFormat ?? aiPreconFormat;
  const randomPool =
    modePrecons === null
      ? null
      : randomFormat === ""
        ? modePrecons.length
        : modePrecons.filter((p) => p.formats.includes(randomFormat)).length;
  /** The favourites that fit the mode: own decks and sample decks as in DeckSelect, Forge's precons as in modePrecons. */
  const favouritePool: readonly ({ text: string; preconId?: never } | { text: null; preconId: string })[] = [
    ...savedDecks
      .filter((d) => favourites.has(`saved:${d.id}`) && isCommanderDeck(d.text) === (modeFormat !== null))
      .map((d) => ({ text: d.text })),
    ...(modeFormat !== null ? [] : sampleDecks)
      .filter((d) => favourites.has(`sample:${d.id}`))
      .map((d) => ({ text: d.text })),
    ...(modePrecons ?? []).filter((p) => favourites.has(preconKey(p.id))).map((p) => ({ text: null, preconId: p.id })),
  ];
  const aiDeckMissing =
    !fixedDeck &&
    ((aiDeckSource === "favourite" && (favouritePool.length === 0 || drawing)) ||
      (aiDeckSource === "precon" && aiPrecon === null) ||
      (aiDeckSource === "randomPrecon" && (randomPool === null || randomPool === 0 || drawing)));

  const browser =
    browsing === null ? null : (
      <PreconBrowser
        precons={modePrecons}
        formats={editor.formats}
        title={t(browsing === "player" ? "precons.titlePlayer" : "precons.titleAi")}
        action={t(browsing === "player" ? "precons.usePlayer" : "precons.useAi")}
        onPick={pickPrecon}
        onShowCards={viewer.showPrecon}
        onClose={() => setBrowsing(null)}
      />
    );

  return (
    <div className="start">
      {browser}
      {viewer.viewing && (
        <DeckCardsDialog
          title={viewer.viewing.title}
          text={viewer.viewing.text}
          editor={editor}
          connected={connected}
          onSend={onSend}
          onClose={viewer.close}
        />
      )}
      <section className="start__hero">
        <div className="start__hero-art" aria-hidden="true">
          {deckColors === null ? <SingleLandscape color="W" /> : <DeckLandscape colors={deckColors} />}
          <Embers />
          <StartSeason />
        </div>
        <div className="start__intro">
          <h2 className="start__title">{t("start.heading")}</h2>
          <p className="start__tagline">{t("app.tagline")}</p>
        </div>
        <div className="start__player">
          <label className="field">
            <span className="field__label start__caps">{t("start.name")}</span>
            <input className="input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          </label>
          {onLoadProfile && (
            <button type="button" className="start__load-profile" onClick={onLoadProfile}>
              {t("start.loadProfile")}
            </button>
          )}
          {fixedDeck ? (
            <div className="field start__deck-text">
              <span className="field__label start__caps">{t("start.deckHeading")}</span>
              <p>{t(`mode.${mode}Deck`)}</p>
            </div>
          ) : (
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
                  onPick={setDeck}
                />
                <button
                  type="button"
                  className="button"
                  onClick={() => viewer.showText(t("deckCards.titlePlayer"), deck)}
                >
                  {t("deckCards.show")}
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={!connected}
                  onClick={() => {
                    needList();
                    setBrowsing("player");
                  }}
                >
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
                onColors={setDeckColors}
              />
              <details className="start__deck-list">
                <summary>{t("start.deckEdit")}</summary>
                <DeckLinkField
                  editor={editor}
                  connected={connected}
                  onSend={onSend}
                  onDeck={(_name, text) => setDeck(text)}
                />
                <label className="field__label" htmlFor={`${id}-deck`}>
                  {t("start.deck")}
                </label>
                <textarea
                  id={`${id}-deck`}
                  className="input deck-input"
                  rows={12}
                  value={deck}
                  aria-describedby={`${id}-deck-hint`}
                  onChange={(e) => setDeck(e.target.value)}
                />
                <span id={`${id}-deck-hint`} className="muted small">
                  {t("start.deckHint")}
                </span>
              </details>
            </div>
          )}
        </div>
      </section>

      <div className="start__mode-bar">
        <div className="start__mode" role="radiogroup" aria-labelledby={`${id}-mode`}>
          <span id={`${id}-mode`} className="field__label start__caps">
            {t("mode.label")}
          </span>
          <div className="segmented">
            {MODES.map((m) => (
              <label key={m} className="segmented__option">
                <input
                  type="radio"
                  name={`${id}-mode`}
                  value={m}
                  checked={mode === m}
                  onChange={() => {
                    onMode(m);
                    // No sample deck has a commander: the gateway picks a deck for the mode instead.
                    if (m !== "constructed" && aiDeckSource === "random") setAiDeckSource("default");
                  }}
                />
                <span>{t(`mode.${m}`)}</span>
              </label>
            ))}
          </div>
        </div>
        {MULTIPLAYER_MODES.has(mode) && (
          <label className="field field--inline">
            <span className="field__label">{t("start.players")}</span>
            <select className="input" value={players} onChange={(e) => setPlayers(Number(e.target.value))}>
              {PLAYER_COUNTS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="muted small start__mode-hint">
          {t(`mode.${mode}Hint`)}
          {MULTIPLAYER_MODES.has(mode) && ` ${t("start.playersHint")}`}
        </p>
      </div>

      <div className="start__tiles">
        <section className="start__tile start__tile--friends">
          <h3 className="start__tile-title">
            <TileIcon kind="friends" />
            {t("start.friends")}
          </h3>
          <p className="muted">{t("start.friendsHint")}</p>
          <div className="start__actions">
            <button
              type="button"
              className="button button--primary"
              disabled={!connected}
              onClick={() =>
                start(
                  {
                    type: "createRoom",
                    playerName: name,
                    opponent: "human",
                    aiDeck: null,
                    aiLevel: null,
                    mode,
                    seats,
                  },
                  false,
                )
              }
            >
              {t("start.createRoom")}
            </button>
            <div className="start__join">
              <label className="field field--inline">
                <span className="field__label">{t("start.code")}</span>
                <input
                  className="input start__code"
                  value={code}
                  maxLength={6}
                  autoCapitalize="characters"
                  spellCheck={false}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              </label>
              <button
                type="button"
                className="button"
                disabled={!connected || code.trim().length !== 6}
                onClick={() => start({ type: "joinRoom", code: code.trim(), playerName: name }, false)}
              >
                {t("start.join")}
              </button>
              <button
                type="button"
                className="button button--ghost"
                disabled={!connected || code.trim().length !== 6}
                title={t("start.watchHint")}
                onClick={() => {
                  writeStored("local", NAME_KEY, name);
                  onWatch(code.trim(), name);
                }}
              >
                {t("start.watch")}
              </button>
            </div>
          </div>
        </section>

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
          {fixedDeck ? (
            <p className="muted">{t("start.aiDeckFixed")}</p>
          ) : (
            <>
              <label className="field field--inline">
                <span className="field__label">{t("start.aiDeckSource")}</span>
                <select
                  className="input"
                  value={aiDeckSource}
                  onChange={(e) => {
                    const source = e.target.value as AiDeckSource;
                    setAiDeckSource(source);
                    if (source === "precon" || source === "randomPrecon" || source === "favourite") needList();
                  }}
                >
                  <option value="default">{t("start.aiDeckSource.default")}</option>
                  {modeFormat === null && <option value="random">{t("start.aiDeckSource.random")}</option>}
                  <option value="own">{t("start.aiDeckSource.own")}</option>
                  <option value="precon">{t("start.aiDeckSource.precon")}</option>
                  <option value="randomPrecon">{t("start.aiDeckSource.randomPrecon")}</option>
                  <option value="favourite">{t("start.aiDeckSource.favourite")}</option>
                </select>
              </label>
              {aiDeckSource === "precon" ? (
                <div className="field start__ai-precon">
                  <span className="muted">
                    {aiPrecon === null ? t("start.aiPreconNone") : t("start.aiPrecon", { name: aiPrecon.name })}
                  </span>
                  <button
                    type="button"
                    className="button"
                    disabled={!connected}
                    onClick={() => {
                      needList();
                      setBrowsing("ai");
                    }}
                  >
                    {t("start.aiPreconChoose")}
                  </button>
                  {aiPrecon !== null && <CommanderLine names={aiPrecon.commanders} />}
                </div>
              ) : aiDeckSource === "randomPrecon" ? (
                <>
                  {modeFormat === null && (
                    <label className="field field--inline">
                      <span className="field__label">{t("start.aiPreconFormat")}</span>
                      <select
                        className="input"
                        value={aiPreconFormat}
                        disabled={editor.formats === null}
                        onChange={(e) => setAiPreconFormat(e.target.value)}
                      >
                        <option value="">{t("precons.allFormats")}</option>
                        {(editor.formats ?? []).map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <p className="muted">
                    {randomPool === null
                      ? t("precons.loading")
                      : randomPool === 0
                        ? t("start.aiPreconRandomNone", { format: randomFormat })
                        : t("start.aiPreconRandom", { count: randomPool })}
                  </p>
                </>
              ) : aiDeckSource === "favourite" ? (
                <p className="muted">
                  {favouritePool.length === 0
                    ? t("start.aiDeckFavouriteNone")
                    : t("start.aiDeckFavourite", { count: favouritePool.length })}
                </p>
              ) : aiDeckSource === "own" ? (
                <div className="field start__ai-deck">
                  <label className="field__label" htmlFor={`${id}-ai-deck`}>
                    {t("start.aiDeck")}
                  </label>
                  <DeckSelect
                    deck={aiDeck}
                    saved={savedDecks}
                    mode={mode}
                    editor={editor}
                    connected={connected}
                    onSend={onSend}
                    onPick={setAiDeck}
                  />
                  <DeckCommanderLine text={aiDeck} />
                  <textarea
                    id={`${id}-ai-deck`}
                    className="input deck-input"
                    rows={8}
                    value={aiDeck}
                    onChange={(e) => setAiDeck(e.target.value)}
                  />
                  <DeckTextFacts scope="ai" text={aiDeck} editor={editor} connected={connected} onSend={onSend} />
                </div>
              ) : (
                <p className="muted">
                  {t(
                    mode !== "constructed" && !hasFixedDeck(mode)
                      ? AI_DEFAULT_TEXT[mode]
                      : aiDeckSource === "random"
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
              disabled={!connected || aiDeckMissing}
              onClick={() =>
                fixedDeck
                  ? playAi(null)
                  : aiDeckSource === "randomPrecon"
                    ? playAiWithRandomPrecon()
                    : aiDeckSource === "favourite"
                      ? playAiWithRandomFavourite()
                      : playAi(chosenAiDeck())
              }
            >
              {t("start.play")}
            </button>
            {preconMissing && <p className="modal__error">{t("precons.missing")}</p>}
          </div>
        </section>

        <section className="start__tile start__tile--draft">
          <h3 className="start__tile-title">
            <TileIcon kind="draft" />
            {t("start.draft")}
          </h3>
          <p className="muted">{t("start.draftHint")}</p>
          <div className="start__actions">
            <div className="start__join">
              <button
                type="button"
                className="button button--primary"
                disabled={!connected}
                onClick={() =>
                  draft({
                    type: "createDraft",
                    playerName: name,
                    format: null,
                    bestOf: null,
                    setCode: null,
                    seed: null,
                    seats: null,
                    setMode: null,
                    setCodes: null,
                  })
                }
              >
                {t("start.createDraft")}
              </button>
              <button
                type="button"
                className="button"
                disabled={!connected}
                onClick={() =>
                  draft({
                    type: "createDraft",
                    playerName: name,
                    format: "sealed",
                    bestOf: null,
                    setCode: null,
                    seed: null,
                    seats: null,
                    setMode: null,
                    setCodes: null,
                  })
                }
              >
                {t("start.createSealed")}
              </button>
            </div>
            <div className="start__join">
              <label className="field field--inline">
                <span className="field__label">{t("start.draftCode")}</span>
                <input
                  className="input start__code"
                  value={draftCode}
                  maxLength={6}
                  autoCapitalize="characters"
                  spellCheck={false}
                  onChange={(e) => setDraftCode(e.target.value.toUpperCase())}
                />
              </label>
              <button
                type="button"
                className="button"
                disabled={!connected || draftCode.trim().length !== 6}
                onClick={() => draft({ type: "joinDraft", code: draftCode.trim(), playerName: name })}
              >
                {t("start.joinDraft")}
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="start__more">
        {scenario && onScenario && (
          <section className="start__tile start__tile--small start__tile--scenario">
            <h3 className="start__tile-title">
              <TileIcon kind="puzzle" />
              {t("start.scenario", { name: scenarioLabel(t, scenario.name) })}
            </h3>
            {scenario.goal !== "" && <p className="muted">{scenario.goal}</p>}
            <div className="start__actions">
              <button
                type="button"
                className="button button--primary"
                disabled={!connected}
                onClick={() => {
                  writeStored("local", NAME_KEY, name);
                  onScenario(name.trim() === "" ? t("scenario.defaultName") : name);
                }}
              >
                {t("start.startScenario")}
              </button>
            </div>
          </section>
        )}
        {onPuzzle && (
          <section className="start__tile start__tile--small start__tile--tutorial">
            <h3 className="start__tile-title">
              <TileIcon kind="tutorial" />
              {t("start.tutorial")}
            </h3>
            <p className="muted">{t("start.tutorialHint")}</p>
            {tutorialDone && <p className="muted small">✓ {t("start.tutorialDone")}</p>}
            <div className="start__actions">
              <button
                type="button"
                className="button"
                disabled={!connected}
                onClick={() => {
                  writeStored("local", NAME_KEY, name);
                  const playerName = name.trim() === "" ? t("tutorial.defaultName") : name;
                  onPuzzle({ type: "startPuzzle", playerName, puzzleId: TUTORIAL_ID });
                }}
              >
                {t("start.startTutorial")}
              </button>
            </div>
          </section>
        )}
        <ReplayOption connected={connected} onReplay={onReplay} />
        {onPuzzle && (
          <PuzzleOption
            connected={connected}
            puzzles={puzzles}
            onSend={onSend}
            onStart={(puzzleId) => {
              writeStored("local", NAME_KEY, name);
              onPuzzle({ type: "startPuzzle", playerName: name, puzzleId });
            }}
          />
        )}
        {onStartListed && (
          <ScenarioOption
            connected={connected}
            scenarios={scenarios}
            onSend={onSend}
            onStart={(scenario) => {
              writeStored("local", NAME_KEY, name);
              onStartListed(name.trim() === "" ? t("scenario.defaultName") : name, scenario);
            }}
          />
        )}
      </div>
      {!connected && <p className="muted">{t("start.notConnected")}</p>}
    </div>
  );
}

/**
 * The test scenarios (phase 066, dev.sh --scenarios): the last tile, across the whole width, with the list in it. It
 * asks for the list whenever the start page shows or the connection comes back, so an edited or new file shows without
 * a restart.
 */
function ScenarioOption({
  connected,
  scenarios,
  onSend,
  onStart,
}: {
  connected: boolean;
  scenarios: readonly ScenarioInfo[] | null;
  onSend: (message: ClientMessage) => void;
  onStart: (scenario: string) => void;
}) {
  const t = useT();
  // The caller's onSend may be a new function on every render; asking must not repeat then.
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);
  useEffect(() => {
    if (connected) send.current({ type: "getScenarios" });
  }, [connected]);
  return (
    <section className="start__tile start__tile--small start__tile--scenario start__tile--wide">
      <h3 className="start__tile-title">
        <TileIcon kind="puzzle" />
        {t("start.scenarios")}
      </h3>
      <p className="muted">{t("start.scenariosHint")}</p>
      <ScenarioList scenarios={scenarios} current={null} connected={connected} onStart={onStart} />
    </section>
  );
}

/** Forge's puzzles (phase 053): a button that opens the list. */
function PuzzleOption({
  connected,
  puzzles,
  onSend,
  onStart,
}: {
  connected: boolean;
  puzzles: readonly PuzzleInfo[] | null;
  onSend: (message: ClientMessage) => void;
  onStart: (puzzleId: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [solved] = useState(readSolved);
  // The list is a dialog of its own, outside the tile: the tile is a layer of its own for its pattern.
  return (
    <>
      <section className="start__tile start__tile--small start__tile--puzzle">
        <h3 className="start__tile-title">
          <TileIcon kind="puzzle" />
          {t("start.puzzles")}
        </h3>
        <p className="muted">{t("start.puzzlesHint")}</p>
        <div className="start__actions">
          <button
            type="button"
            className="button"
            disabled={!connected}
            onClick={() => {
              if (puzzles === null) onSend({ type: "getPuzzles" });
              setOpen(true);
            }}
          >
            {t("start.choosePuzzle")}
          </button>
        </div>
      </section>
      {open && (
        <PuzzleBrowser
          puzzles={puzzles}
          solved={solved}
          connected={connected}
          onStart={(p) => onStart(p.id)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Opens a downloaded pick log (phase 015). Only checks that the file is one; the gateway replays it. */
function ReplayOption({ connected, onReplay }: { connected: boolean; onReplay: (log: DraftLog) => void }) {
  const t = useT();
  const id = useId();
  const [wrongFile, setWrongFile] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const open = async (file: File | undefined) => {
    if (!file) return;
    const log = parsePickLog(await file.text());
    setWrongFile(log === null);
    if (log) onReplay(log);
  };
  return (
    <section className="start__tile start__tile--small start__tile--replay">
      <h3 className="start__tile-title">
        <TileIcon kind="replay" />
        {t("start.replay")}
      </h3>
      <p className="muted" id={`${id}-hint`}>
        {t("start.replayHint")}
      </p>
      <div className="start__actions">
        <button type="button" className="button" disabled={!connected} onClick={() => file.current?.click()}>
          {t("start.replayOpen")}
        </button>
        <input
          ref={file}
          type="file"
          hidden
          accept=".json,application/json"
          disabled={!connected}
          aria-label={t("start.replayFile")}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = ""; // the same file can be opened again
          }}
        />
        {wrongFile && (
          <p className="muted" role="alert">
            {t("start.replayWrongFile")}
          </p>
        )}
      </div>
    </section>
  );
}

/** Where each spark starts and how long it takes to rise: fixed, so the picture is the same on every visit. */
const EMBERS = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(-((i * 0.73) % 6)).toFixed(2)}s`,
  duration: `${5 + ((i * 7) % 4)}s`,
  size: i % 5 === 0 ? "large" : i % 3 === 0 ? "small" : "",
}));

/** Sparks rising from the bottom of the start page's landscape (phase 055); decoration, hidden with reduced motion. */
function Embers() {
  return (
    <div className="embers">
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className={e.size === "" ? "embers__spark" : `embers__spark embers__spark--${e.size}`}
          style={{ left: e.left, animationDelay: e.delay, animationDuration: e.duration }}
        />
      ))}
    </div>
  );
}
