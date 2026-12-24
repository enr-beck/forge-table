import { CardNamesProvider } from "./components/CardNames.tsx";
import { loadCardNameLanguage, saveCardNameLanguage, type CardNameLanguage } from "./game/cardNames.ts";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  PROTOCOL_VERSION,
  type ClientAction,
  type ClientMessage,
  type GameMode,
  type ServerMessage,
} from "@forge-table/protocol";
import { config } from "./config.ts";
import {
  disconnectedOpponents,
  drawOfferToAnswer,
  initialState,
  reducer,
  type ConnectionStatus,
} from "./game/reducer.ts";
import { cardIndex, seats } from "./game/display.ts";
import { useGateway, type Gateway, type SocketFactory } from "./net/useGateway.ts";
import { DRAFT_TOKEN_KEY, readStored, TOKEN_KEY, WATCH_KEY, writeStored } from "./net/storage.ts";
import { loadLocale, saveLocale, type Locale } from "./i18n/index.ts";
import { loadMotion, saveMotion, useMotion, type MotionSetting } from "./game/motion.ts";
import { currentSeason, loadSeasonal, saveSeasonal, SeasonContext } from "./game/season.ts";
import { SnowFilters } from "./components/Season.tsx";
import { loadTimings, saveTiming, type Timings } from "./game/timings.ts";
import { LocaleProvider, useT } from "./i18n/I18nContext.tsx";
import { StartScreen, storedDeck, type StartRequest } from "./components/StartScreen.tsx";
import { puzzleGoal } from "./components/PuzzleBrowser.tsx";
import { ScenarioBrowser } from "./components/ScenarioBrowser.tsx";
import { ScenarioGuide } from "./components/ScenarioGuide.tsx";
import { markSolved } from "./puzzles/puzzles.ts";
import { TutorialCoach } from "./tutorial/TutorialCoach.tsx";
import { TUTORIAL_ID, tutorialAuto } from "./tutorial/steps.ts";
import { StartFailed } from "./components/StartFailed.tsx";
import { WatchingRoom } from "./components/WatchingRoom.tsx";
import { Lobby } from "./components/Lobby.tsx";
import { GameTable } from "./components/GameTable.tsx";
import { RequestDialog } from "./components/dialogs/RequestDialog.tsx";
import { ConcedeDialog, DrawOfferDialog, GameOverDialog, Notices, SessionLostDialog } from "./components/Overlays.tsx";
import { CardImagesProvider } from "./components/CardImages.tsx";
import { DeckLookupProvider } from "./components/decks/DeckLookup.tsx";
import { CardBacksProvider, type CardBackOf } from "./components/CardBacks.tsx";
import {
  drawnCardBack,
  loadCardBack,
  parseCardBack,
  saveCardBack,
  wireCardBack,
  type CardBackLook,
} from "./game/cardBacks.ts";
import { DraftScreen } from "./components/draft/DraftScreen.tsx";
import { ReplayScreen } from "./components/draft/ReplayScreen.tsx";
import { DraftRatingsProvider } from "./components/draft/DraftRatings.tsx";
import { SettingsDialog } from "./components/SettingsDialog.tsx";
import { loadGameLogOpen, saveGameLogOpen } from "./game/gameLog.ts";
import { START_KEYS, storedPlayerName } from "./game/startChoices.ts";
import { reloadFavourites } from "./decks/favourites.ts";
import { gatewayProfiles, type ProfileApi } from "./profile/api.ts";
import { useProfile } from "./profile/useProfile.ts";
import { saveSettingsPage } from "./game/settingsPages.ts";
import { DeckManager } from "./components/decks/DeckManager.tsx";
import { deckKeyOf, reloadDeckStats, rememberPreconTexts } from "./decks/deckStats.ts";
import { PLAYED_DECK_KEY, useRecordGame } from "./decks/useRecordGame.ts";
import { loadDecks, saveDecks, type SavedDeck } from "./decks/deckStore.ts";
import { loadHandZoom, saveHandZoom } from "./game/handZoom.ts";
import { loadDrawnPlace, saveDrawnPlace, type DrawnPlace } from "./game/drawnCards.ts";
import { loadLiftPlayable, saveLiftPlayable } from "./game/liftPlayable.ts";
import {
  loadKeywordIconLayouts,
  loadKeywordIcons,
  saveKeywordIconLayouts,
  saveKeywordIcons,
  type KeywordIconLayouts,
  type KeywordIconStyle,
} from "./game/keywordIcons.ts";
import { KeywordIconLayoutsSetting, KeywordIconsSetting } from "./components/KeywordIcons.tsx";
import { loadStackSide, saveStackSide, type StackSide } from "./game/stackSide.ts";
import { loadTableOptions, saveTableOption, type TableOptions } from "./game/tableOptions.ts";
import { loadAutoSettings, saveAutoSetting, type AutoSettings } from "./game/autoSettings.ts";
import { answersOrderItself, useAutoOrder } from "./components/useAutoOrder.ts";
import { useGameSounds } from "./components/useGameSounds.ts";
import { SoundPlayer } from "./audio/soundPlayer.ts";
import { loadSoundSettings, saveSoundSettings, soundsForEvents, type SoundSettings } from "./game/sounds.ts";
import {
  DEFAULT_LOOK,
  SAMPLE_COLORS,
  loadBackgroundsSetting,
  seatLook,
  loadBrightness,
  saveBackgroundsSetting,
  saveBrightness,
  loadBlur,
  loadOpponentHalf,
  shuffledStyles,
  saveBlur,
  saveOpponentHalf,
  wireMotif,
  type BackgroundLook,
  type BackgroundSetting,
  type OpponentHalf,
} from "./game/backgrounds.ts";
import {
  loadCardImagesSetting,
  loadCardImageStyle,
  loadStandardArtSetting,
  saveCardImagesSetting,
  saveCardImageStyle,
  type CardImageStyle,
  saveStandardArtSetting,
} from "./game/cardImages.ts";

/** Gateway errors after which this tab's seat is gone, so its token is useless. */
const SESSION_ERROR_CODES = new Set(["invalid_token", "replaced", "room_closed"]);
/** Actions that answer Forge's prompt. */
const ANSWERS_PROMPT: ReadonlySet<ClientAction["kind"]> = new Set(["ok", "cancel", "passUntilEndOfTurn"]);
/** Gateway errors after which this tab's draft seat is gone. */
const DRAFT_ERROR_CODES = new Set(["invalid_draft_token", "draft_replaced", "draft_closed"]);

/** Gateway errors after which a watched room is not watched again. */
const WATCH_ERROR_CODES: ReadonlySet<string> = new Set(["room_not_found", "too_many_spectators", "room_closed"]);

const ignoreAction = () => {};

/** The room this tab watches, from session storage (phase 051); null when none or unreadable. */
function readWatched(): { code: string; name: string } | null {
  try {
    const v: unknown = JSON.parse(readStored("session", WATCH_KEY) ?? "null");
    if (typeof v === "object" && v !== null && "code" in v && "name" in v) {
      const { code, name } = v;
      if (typeof code === "string" && typeof name === "string") return { code, name };
    }
  } catch {
    // not JSON: nothing to watch
  }
  return null;
}

export function App({
  initialLocale,
  createSocket,
  profiles = gatewayProfiles,
}: {
  initialLocale: Locale;
  createSocket?: SocketFactory;
  profiles?: ProfileApi;
}) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const changeLocale = (next: Locale) => {
    saveLocale(next);
    setLocale(next);
  };
  const [timings, setTimings] = useState(loadTimings);
  const changeTiming = (name: keyof Timings, ms: number) => {
    saveTiming(name, ms);
    setTimings((all) => ({ ...all, [name]: ms }));
  };
  const [motion, setMotion] = useState(loadMotion);
  const changeMotion = (next: MotionSetting) => {
    saveMotion(next);
    setMotion(next);
  };
  useMotion(motion);
  const [cardImages, setCardImages] = useState(loadCardImagesSetting);
  const changeCardImages = (on: boolean) => {
    saveCardImagesSetting(on);
    setCardImages(on);
  };
  const [standardArt, setStandardArt] = useState(loadStandardArtSetting);
  const changeStandardArt = (on: boolean) => {
    saveStandardArtSetting(on);
    setStandardArt(on);
  };
  const [chosenCardNames, setCardNames] = useState(loadCardNameLanguage);
  const cardNames = chosenCardNames ?? locale;
  const changeCardNames = (language: CardNameLanguage) => {
    saveCardNameLanguage(language);
    setCardNames(language);
  };
  const [imageStyle, setImageStyle] = useState(loadCardImageStyle);
  const changeImageStyle = (style: CardImageStyle) => {
    saveCardImageStyle(style);
    setImageStyle(style);
  };
  const [keywordIcons, setKeywordIcons] = useState(loadKeywordIcons);
  const changeKeywordIcons = (style: KeywordIconStyle) => {
    saveKeywordIcons(style);
    setKeywordIcons(style);
  };
  const [keywordIconLayouts, setKeywordIconLayouts] = useState(loadKeywordIconLayouts);
  const changeKeywordIconLayouts = (layouts: KeywordIconLayouts) => {
    saveKeywordIconLayouts(layouts);
    setKeywordIconLayouts(layouts);
  };
  // Settings imported or reset (phase 063): everything is read again; Shell does the same for its own.
  const reloadSettings = () => {
    setLocale(loadLocale(navigator.languages));
    setTimings(loadTimings());
    setMotion(loadMotion());
    setCardImages(loadCardImagesSetting());
    setStandardArt(loadStandardArtSetting());
    setCardNames(loadCardNameLanguage());
    setImageStyle(loadCardImageStyle());
    setKeywordIcons(loadKeywordIcons());
    setKeywordIconLayouts(loadKeywordIconLayouts());
  };
  return (
    <LocaleProvider value={locale}>
      <CardNamesProvider language={cardNames}>
        <CardImagesProvider
          enabled={cardImages}
          standardArt={standardArt}
          style={imageStyle}
          previewDelay={timings.preview}
        >
          <KeywordIconsSetting.Provider value={keywordIcons}>
            <KeywordIconLayoutsSetting.Provider value={keywordIconLayouts}>
              <Shell
                locale={locale}
                onLocale={changeLocale}
                timings={timings}
                onTiming={changeTiming}
                motion={motion}
                onMotion={changeMotion}
                onReloadSettings={reloadSettings}
                profiles={profiles}
                cardImages={cardImages}
                onCardImages={changeCardImages}
                standardArt={standardArt}
                onStandardArt={changeStandardArt}
                cardNames={cardNames}
                onCardNames={changeCardNames}
                imageStyle={imageStyle}
                onImageStyle={changeImageStyle}
                keywordIcons={keywordIcons}
                onKeywordIcons={changeKeywordIcons}
                keywordIconLayouts={keywordIconLayouts}
                onKeywordIconLayouts={changeKeywordIconLayouts}
                {...(createSocket ? { createSocket } : {})}
              />
            </KeywordIconLayoutsSetting.Provider>
          </KeywordIconsSetting.Provider>
        </CardImagesProvider>
      </CardNamesProvider>
    </LocaleProvider>
  );
}

function Shell({
  locale,
  onLocale,
  cardImages,
  onCardImages,
  standardArt,
  onStandardArt,
  cardNames,
  onCardNames,
  imageStyle,
  onImageStyle,
  keywordIcons,
  onKeywordIcons,
  keywordIconLayouts,
  onKeywordIconLayouts,
  timings,
  onTiming,
  motion,
  onMotion,
  onReloadSettings,
  profiles,
  createSocket,
}: {
  locale: Locale;
  onLocale: (l: Locale) => void;
  cardImages: boolean;
  onCardImages: (on: boolean) => void;
  standardArt: boolean;
  onStandardArt: (on: boolean) => void;
  cardNames: CardNameLanguage;
  onCardNames: (language: CardNameLanguage) => void;
  imageStyle: CardImageStyle;
  onImageStyle: (style: CardImageStyle) => void;
  keywordIcons: KeywordIconStyle;
  onKeywordIcons: (style: KeywordIconStyle) => void;
  keywordIconLayouts: KeywordIconLayouts;
  onKeywordIconLayouts: (layouts: KeywordIconLayouts) => void;
  timings: Timings;
  onTiming: (name: keyof Timings, ms: number) => void;
  motion: MotionSetting;
  onMotion: (motion: MotionSetting) => void;
  onReloadSettings: () => void;
  profiles: ProfileApi;
  createSocket?: SocketFactory;
}) {
  const t = useT();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [backgrounds, setBackgrounds] = useState(loadBackgroundsSetting);
  const [opponentHalf, setOpponentHalf] = useState(loadOpponentHalf);
  const changeOpponentHalf = (half: OpponentHalf) => {
    saveOpponentHalf(half);
    setOpponentHalf(half);
  };
  const changeBackgrounds = (setting: BackgroundSetting) => {
    saveBackgroundsSetting(setting);
    // Written down too: without a stored choice, loadOpponentHalf goes by the style.
    saveOpponentHalf(opponentHalf);
    setBackgrounds(setting);
  };
  const [blur, setBlur] = useState(loadBlur);
  const changeBlur = (percent: number) => {
    saveBlur(percent);
    setBlur(percent);
  };
  // Style "Random" (phase 063): the next one of a shuffled row for each game, also within a match.
  const [randomStyles] = useState(shuffledStyles);
  /** The start page's game mode; not stored, so a reload opens the page with Constructed. */
  const [startMode, setStartMode] = useState<GameMode>("constructed");
  const [games, setGames] = useState(0);
  const playing = state.game !== null && state.gameOver === null;
  const [wasPlaying, setWasPlaying] = useState(playing);
  if (playing !== wasPlaying) {
    setWasPlaying(playing);
    if (playing) setGames(games + 1);
  }
  const drawnStyle = randomStyles[games % randomStyles.length] ?? DEFAULT_LOOK.style;
  const look = useMemo<BackgroundLook>(
    () => ({ ...backgrounds, style: backgrounds.style === "random" ? drawnStyle : backgrounds.style }),
    [backgrounds, drawnStyle],
  );
  const [brightness, setBrightness] = useState(loadBrightness);
  const changeBrightness = (percent: number) => {
    saveBrightness(percent);
    setBrightness(percent);
  };
  const [auto, setAuto] = useState(loadAutoSettings);
  const changeAuto = (name: keyof AutoSettings, on: boolean) => {
    saveAutoSetting(name, on);
    setAuto((s) => ({ ...s, [name]: on }));
  };
  const [stackSide, setStackSide] = useState(loadStackSide);
  const changeStackSide = (side: StackSide) => {
    saveStackSide(side);
    setStackSide(side);
  };
  const [handZoom, setHandZoom] = useState(loadHandZoom);
  const changeHandZoom = (percent: number) => {
    saveHandZoom(percent);
    setHandZoom(percent);
  };
  const [liftPlayable, setLiftPlayable] = useState(loadLiftPlayable);
  const changeLiftPlayable = (on: boolean) => {
    saveLiftPlayable(on);
    setLiftPlayable(on);
  };
  const [seasonal, setSeasonal] = useState(loadSeasonal);
  const changeSeasonal = (on: boolean) => {
    saveSeasonal(on);
    setSeasonal(on);
  };
  const season = seasonal ? currentSeason() : null;
  const [drawnPlace, setDrawnPlace] = useState(loadDrawnPlace);
  const changeDrawnPlace = (place: DrawnPlace) => {
    saveDrawnPlace(place);
    setDrawnPlace(place);
  };
  const [tableOptions, setTableOptions] = useState(loadTableOptions);
  const changeTableOption = (name: keyof TableOptions, on: boolean) => {
    saveTableOption(name, on);
    setTableOptions((s) => ({ ...s, [name]: on }));
  };
  // Our card back (phase 045): the gateway shows it to everybody at the table.
  const [cardBack, setCardBack] = useState(loadCardBack);
  const changeCardBack = (look: CardBackLook) => {
    saveCardBack(look);
    setCardBack(look);
  };
  // Sounds at the table (phase 049): one player for the tab, its setting kept in this browser.
  const [player] = useState(() => new SoundPlayer());
  const [sound, setSound] = useState(loadSoundSettings);
  useEffect(() => player.setSettings(sound), [player, sound]);
  const changeSound = (next: SoundSettings) => {
    saveSoundSettings(next);
    player.setSettings(next);
    setSound(next);
  };
  const reloadSettings = () => {
    onReloadSettings();
    setBackgrounds(loadBackgroundsSetting());
    setOpponentHalf(loadOpponentHalf());
    setBrightness(loadBrightness());
    setBlur(loadBlur());
    setAuto(loadAutoSettings());
    setStackSide(loadStackSide());
    setHandZoom(loadHandZoom());
    setLiftPlayable(loadLiftPlayable());
    setDrawnPlace(loadDrawnPlace());
    setSeasonal(loadSeasonal());
    setTableOptions(loadTableOptions());
    setCardBack(loadCardBack());
    setSound(loadSoundSettings());
  };
  // Forge's game events arrive in onMessage, which must not change with the game: it reads our id from here.
  const youIdRef = useRef<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Forge's game log at the table (phase 036): open or closed, kept in this browser.
  const [logOpen, setLogOpen] = useState(loadGameLogOpen);
  const changeLogOpen = (open: boolean) => {
    saveGameLogOpen(open);
    setLogOpen(open);
  };
  // Nothing is passed behind the open popup; closing it starts the wait again.
  const activeAuto = useMemo(
    () => (settingsOpen ? { ...auto, autoPass: false, autoEndMain: false } : auto),
    [auto, settingsOpen],
  );
  const [confirmConcede, setConfirmConcede] = useState(false);
  // The guide of a test scenario (phase 059) is open at the start; the header button opens it again.
  const [scenarioOpen, setScenarioOpen] = useState(true);
  // The tutorial's notes (phase 080), shown until hidden; the header button brings them back.
  const [coachOpen, setCoachOpen] = useState(true);
  // The list of test scenarios (phase 066) is open for a player of this name; null = closed.
  const [scenarioChooser, setScenarioChooser] = useState<string | null>(null);
  // The start page's choice, kept until the seat is ours and the deck has been sent.
  const pending = useRef<StartRequest | null>(null);
  // dev.sh --scenario (phase 059): the gateway names its test scenario in `welcome`, and the first one of this page
  // starts it at once, unless a seat, draft or watched room is resumed. Later ones (reconnects) do not.
  const scenarioOffered = useRef(false);
  const defaultScenarioName = useRef("");
  useEffect(() => {
    defaultScenarioName.current = t("scenario.defaultName");
  }, [t]);
  const [lobbyDeck, setLobbyDeck] = useState(() => storedDeck());
  // Decks saved in this browser (phase 016) and whether the deck list is open instead of the start page.
  const [decks, setDecks] = useState<readonly SavedDeck[]>(loadDecks);
  const [decksOpen, setDecksOpen] = useState(false);
  const changeDecks = useCallback((change: (all: readonly SavedDeck[]) => readonly SavedDeck[]) => {
    setDecks((all) => {
      const next = change(all);
      saveDecks(next);
      return next;
    });
  }, []);

  // Settings and decks kept on the gateway under a personal code (phase 065). What arrives from there is in the
  // browser's storage already; here it is read again. The start page keeps its own fields, so it starts anew.
  const [startPage, setStartPage] = useState(0);
  const profile = useProfile(profiles, state.connection === "open", (keys) => {
    reloadSettings();
    setLogOpen(loadGameLogOpen());
    setDecks(loadDecks());
    reloadFavourites();
    reloadDeckStats();
    if (START_KEYS.some((key) => keys.has(key))) setStartPage((n) => n + 1);
  });

  const onMessage = useCallback(
    (message: ServerMessage, send: Gateway["send"]) => {
      if (message.type === "joined") writeStored("session", TOKEN_KEY, message.token);
      if (message.type === "error" && SESSION_ERROR_CODES.has(message.code)) writeStored("session", TOKEN_KEY, null);
      if (message.type === "draftJoined") writeStored("session", DRAFT_TOKEN_KEY, message.token);
      if (message.type === "error" && DRAFT_ERROR_CODES.has(message.code))
        writeStored("session", DRAFT_TOKEN_KEY, null);
      // A room that cannot be watched (any more): no new try after the next reconnect.
      if (message.type === "error" && WATCH_ERROR_CODES.has(message.code)) writeStored("session", WATCH_KEY, null);
      dispatch({ type: "server", message });
      if (message.type === "welcome" && message.scenario && !scenarioOffered.current) {
        scenarioOffered.current = true;
        const resuming =
          readStored("session", TOKEN_KEY) !== null ||
          readStored("session", DRAFT_TOKEN_KEY) !== null ||
          readWatched() !== null;
        if (
          !resuming &&
          send({ type: "startScenario", playerName: storedPlayerName() ?? defaultScenarioName.current, scenario: null })
        ) {
          dispatch({ type: "entering" });
        }
      }
      if (message.type === "gameEvents")
        soundsForEvents(message.events, youIdRef.current).forEach((k) => player.play(k));

      const p = pending.current;
      if (!p) return;
      if (message.type === "joined") {
        send({ type: "setDeck", deck: p.deck });
      } else if (message.type === "deckResult") {
        if (message.ok && p.autoReady) send({ type: "setReady", ready: true });
        pending.current = null;
      } else if (message.type === "error") {
        pending.current = null; // e.g. room_not_found: back to the start page
      }
    },
    [player],
  );

  const onStatus = useCallback((status: ConnectionStatus, send: Gateway["send"]) => {
    dispatch({ type: "connection", status });
    if (status === "open") {
      // After a reload or a dropped connection: take our seat back.
      const draftToken = readStored("session", DRAFT_TOKEN_KEY);
      if (draftToken && send({ type: "resumeDraft", token: draftToken })) dispatch({ type: "draftEntering" });
      const token = readStored("session", TOKEN_KEY);
      if (token && send({ type: "resume", token })) dispatch({ type: "entering" });
      // Spectators (phase 051) have no token: they watch the same room again.
      const watched = readWatched();
      if (watched && send({ type: "watchRoom", code: watched.code, playerName: watched.name })) {
        dispatch({ type: "entering" });
      }
    }
  }, []);

  const gateway = useGateway({
    url: config.gatewayUrl,
    pingIntervalMs: config.pingIntervalMs,
    onMessage,
    onStatus,
    ...(createSocket ? { createSocket } : {}),
  });

  const send = useCallback(
    (message: ClientMessage) => {
      if (!gateway.send(message)) return;
      if (message.type === "reply") dispatch({ type: "replySent", requestId: message.requestId });
      if (message.type === "createDraft" || message.type === "joinDraft") dispatch({ type: "draftEntering" });
    },
    [gateway],
  );
  const sendDeck = useCallback(
    (deck: string) => {
      writeStored("session", PLAYED_DECK_KEY, deckKeyOf(deck, decks));
      send({ type: "setDeck", deck });
    },
    [send, decks],
  );
  // Which of Forge's precons a deck text is, for the wins and losses per deck (phase 071).
  const { preconTexts } = state.deckEditor;
  useEffect(() => rememberPreconTexts(preconTexts), [preconTexts]);
  useRecordGame(state);
  useAutoOrder(auto.orderTriggers, state.request, send);
  const act = (action: ClientAction) => {
    send({ type: "action", action });
    if (ANSWERS_PROMPT.has(action.kind)) dispatch({ type: "promptAnswered" });
  };
  const enter = (request: StartRequest) => {
    pending.current = request;
    writeStored("session", PLAYED_DECK_KEY, deckKeyOf(request.deck, decks));
    setLobbyDeck(request.deck);
    if (gateway.send(request.message)) dispatch({ type: "entering" });
    else pending.current = null;
  };
  /** Starts one of Forge's puzzles (phase 053): the gateway seats us and starts the game, no deck to send. */
  const enterPuzzle = (message: Extract<ClientMessage, { type: "startPuzzle" }>) => {
    setCoachOpen(true);
    pending.current = null;
    if (gateway.send(message)) dispatch({ type: "entering" });
  };
  /**
   * Leaves the room (concedes a running game on the gateway) and goes back to the start page –
   * or, for a drafted match, back to the draft, which stays.
   */
  const backToStart = () => {
    setConfirmConcede(false);
    if (state.seat !== null || state.watching !== null) gateway.send({ type: "leaveRoom" });
    writeStored("session", TOKEN_KEY, null);
    writeStored("session", WATCH_KEY, null);
    writeStored("session", PLAYED_DECK_KEY, null);
    pending.current = null;
    if (state.draft !== null && state.sessionLost === null) dispatch({ type: "leaveMatch" });
    else {
      writeStored("session", DRAFT_TOKEN_KEY, null);
      dispatch({ type: "reset" });
    }
  };
  /** Starts a test scenario: one from the list (phase 066), or with null the one of dev.sh --scenario. */
  const startScenario = (playerName: string, scenario: string | null) => {
    setScenarioOpen(true);
    pending.current = null;
    if (gateway.send({ type: "startScenario", playerName, scenario })) dispatch({ type: "entering" });
  };
  /** Asks for the list each time it opens: an edited or new file shows without a restart. */
  const chooseScenario = (playerName: string) => {
    send({ type: "getScenarios" });
    setScenarioChooser(playerName);
  };
  const watch = (code: string, playerName: string) => {
    if (!gateway.send({ type: "watchRoom", code, playerName })) return;
    writeStored("session", WATCH_KEY, JSON.stringify({ code, name: playerName }));
    dispatch({ type: "entering" });
  };
  const leaveDraft = () => {
    gateway.send({ type: "leaveDraft" });
    writeStored("session", DRAFT_TOKEN_KEY, null);
    dispatch({ type: "leaveDraft" });
  };

  // The gateway learns our card back as soon as we have a seat (also after a resume and in a drafted match), and again
  // when it changes; the room message brings back what it stored.
  const ownSeat = state.room?.seats.find((s) => s.seat === state.seat) ?? null;
  const backId = wireCardBack(cardBack);
  const storedBack = ownSeat === null ? undefined : ownSeat.cardBack;
  useEffect(() => {
    if (storedBack !== undefined && storedBack !== backId) gateway.send({ type: "setCardBack", cardBack: backId });
  }, [storedBack, backId, gateway]);
  // Our table background (phase 047), the same way: the gateway shows it to the opponent on our half.
  const storedLook = ownSeat === null ? undefined : ownSeat.background;
  useEffect(() => {
    if (storedLook === undefined) return;
    const motif = wireMotif(look);
    if (storedLook?.style === look.style && storedLook.motif === motif) return;
    gateway.send({ type: "setBackground", style: look.style, motif });
  }, [storedLook, look, gateway]);
  // Other players' card backs and backgrounds, by player id: Forge's player names are the room's seat names.
  const youId = state.game?.youId ?? null;
  const roomSeats = state.room?.seats;
  const gamePlayers = state.game?.players;
  const seatOf = useCallback(
    (playerId: number | null | undefined) => {
      const name = gamePlayers?.find((p) => p.id === playerId)?.name;
      const others = roomSeats?.filter((s) => s.seat !== state.seat) ?? [];
      return others.find((s) => s.name === name) ?? (others.length === 1 ? others[0] : undefined);
    },
    [gamePlayers, roomSeats, state.seat],
  );
  const backgroundOf = useCallback(
    (playerId: number) => seatLook(seatOf(playerId)?.background, look, opponentHalf),
    [seatOf, look, opponentHalf],
  );
  useEffect(() => {
    youIdRef.current = youId;
  }, [youId]);
  const cardBackOf = useCallback<CardBackOf>(
    (playerId) => {
      const own = playerId !== null && playerId !== undefined && playerId === youId;
      const player = gamePlayers?.find((p) => p.id === playerId);
      return drawnCardBack(own ? cardBack : parseCardBack(seatOf(playerId)?.cardBack), {
        colors: player?.colors ?? "",
        name: player?.name ?? null,
      });
    },
    [youId, cardBack, seatOf, gamePlayers],
  );

  const cards = useMemo(() => cardIndex(state.game), [state.game]);
  const youName = state.game ? (seats(state.game).me?.name ?? null) : null;
  // For the pictures in the settings, also before a game.
  const owner = {
    colors: gamePlayers?.find((p) => p.id === youId)?.colors ?? SAMPLE_COLORS,
    name: youName ?? storedPlayerName(),
  };
  // A won puzzle (phase 053) counts as solved in this browser; whether it was won is Forge's verdict.
  const puzzle = state.room?.puzzle ?? null;
  const tutorial = puzzle?.id === TUTORIAL_ID;
  const scenario = state.room?.scenario ?? null;
  const wonPuzzle = puzzle !== null && youName !== null && state.gameOver?.winner === youName ? puzzle.id : null;
  useEffect(() => {
    if (wonPuzzle !== null) markSolved(wonPuzzle);
  }, [wonPuzzle]);
  // Lost while the others play on (phase 050): watch, or leave without changing the game.
  const youOut = state.game ? (seats(state.game).me?.out ?? false) : false;
  const ownDrawOfferOpen =
    state.drawOffer !== null && state.drawOffer.result === null && state.drawOffer.offererId === state.game?.youId;
  const activeId = state.game?.activePlayerId ?? null;
  const activeName = state.game?.players.find((p) => p.id === activeId)?.name ?? null;
  const phase = state.game?.phase ?? null;
  const away = disconnectedOpponents(state);
  useGameSounds({
    player,
    game: state.game,
    buttons: state.buttons,
    request: state.request,
    answeredByClient: answersOrderItself(auto.orderTriggers, state.request),
    autoPassing: state.buttons !== null && activeAuto.autoPass && state.buttons.autoPass && state.buttons.okEnabled,
    winner: state.gameOver ? state.gameOver.winner : undefined,
    youName,
  });

  // Card ratings in draft and sealed (phase 058): both switches are table options.
  const draftRatings = {
    show: tableOptions.showRatings,
    sortByRating: tableOptions.sortByRating,
    onSortByRating: (on: boolean) => changeTableOption("sortByRating", on),
  };

  let main;
  if (state.game) {
    main = (
      <>
        {away.map((s) => (
          <p key={s.seat} className="banner" role="status">
            {t("table.opponentAway", { name: s.name ?? "" })}
          </p>
        ))}
        <GameTable
          backgrounds={look}
          backgroundOf={backgroundOf}
          brightness={brightness}
          blur={blur}
          timings={timings}
          auto={tutorial && !settingsOpen ? tutorialAuto(state.game) : activeAuto}
          defaultStops={tutorial}
          stackSide={stackSide}
          handZoom={handZoom}
          liftPlayable={liftPlayable}
          tableOptions={tableOptions}
          drawnPlace={drawnPlace}
          game={state.game}
          prompt={state.prompt}
          buttons={state.buttons}
          selection={state.selection}
          tip={state.tip}
          canTip={state.canTip}
          gameLog={state.gameLog}
          coinFlip={state.coinFlip}
          diceRoll={state.diceRoll}
          cardFlip={state.cardFlip}
          logOpen={logOpen}
          onCloseLog={() => changeLogOpen(false)}
          // Spectators (phase 051) only look: nothing they click goes to the gateway.
          onAction={state.watching ? ignoreAction : act}
        />
        {tutorial && coachOpen && state.watching === null && !state.gameOver && (
          <TutorialCoach
            game={state.game}
            prompt={state.prompt}
            buttons={state.buttons}
            selection={state.selection}
            onClose={() => setCoachOpen(false)}
          />
        )}
        {state.room?.scenario && scenarioOpen && (
          <ScenarioGuide
            scenario={state.room.scenario}
            onClose={() => setScenarioOpen(false)}
            {...(state.scenariosOffered && youName !== null ? { onChoose: () => chooseScenario(youName) } : {})}
          />
        )}
      </>
    );
  } else if (state.watching !== null) {
    main = <WatchingRoom code={state.watching.roomCode} room={state.room} onLeave={backToStart} />;
  } else if (state.room?.phase === "lobby" && state.seat !== null) {
    main = (
      <Lobby
        room={state.room}
        seat={state.seat}
        deckResult={state.deckResult}
        initialDeck={lobbyDeck}
        savedDecks={decks}
        editor={state.deckEditor}
        connected={state.connection === "open"}
        onSend={send}
        onSetDeck={sendDeck}
        onReady={(ready) => send({ type: "setReady", ready })}
        onFillWithAi={() => send({ type: "fillWithAi" })}
        onLeave={backToStart}
      />
    );
  } else if (state.room?.phase === "finished" && state.seat !== null) {
    main = <StartFailed toDraft={state.draft !== null} onLeave={backToStart} />;
  } else if (state.entering || state.seat !== null) {
    main = <p className="muted">{t("table.waiting")}</p>;
  } else if (state.draft !== null) {
    main = (
      <DraftRatingsProvider value={draftRatings}>
        <DraftScreen
          draft={state.draft}
          sets={state.draftSets}
          deckResult={state.deckResult}
          onSend={send}
          onLeave={leaveDraft}
        />
      </DraftRatingsProvider>
    );
  } else if (state.replay !== null) {
    main = (
      <DraftRatingsProvider value={draftRatings}>
        <ReplayScreen
          log={state.replay.log}
          replay={state.replay.replay}
          onClose={() => dispatch({ type: "closeReplay" })}
        />
      </DraftRatingsProvider>
    );
  } else if (state.draftEntering) {
    main = <p className="muted">{t("draft.loading")}</p>;
  } else if (decksOpen) {
    main = (
      <DeckManager
        decks={decks}
        editor={state.deckEditor}
        connected={state.connection === "open"}
        onDecks={changeDecks}
        onSend={send}
        onClose={() => setDecksOpen(false)}
      />
    );
  } else {
    main = (
      <div className="start-page">
        <StartScreen
          key={startPage}
          connected={state.connection === "open"}
          mode={startMode}
          onMode={setStartMode}
          savedDecks={decks}
          editor={state.deckEditor}
          onSend={send}
          onManageDecks={() => setDecksOpen(true)}
          onStart={enter}
          onWatch={watch}
          onDraft={send}
          onReplay={(log) => {
            if (gateway.send({ type: "replayDraft", log })) dispatch({ type: "replayRequested", log });
          }}
          puzzles={state.puzzles}
          onPuzzle={enterPuzzle}
          scenario={state.serverScenario}
          {...(profile.code === null
            ? {
                onLoadProfile: () => {
                  saveSettingsPage("general");
                  setSettingsOpen(true);
                },
              }
            : {})}
          onScenario={(playerName) => {
            startScenario(playerName, null);
          }}
          scenarios={state.scenarios}
          {...(state.scenariosOffered
            ? { onStartListed: (playerName: string, name: string) => startScenario(playerName, name) }
            : {})}
        />
        <p className="muted small">{t("app.protocol", { version: PROTOCOL_VERSION })}</p>
      </div>
    );
  }

  return (
    <SeasonContext value={season}>
      <div className={`app ${state.game ? "app--game" : ""}`} data-season={season ?? undefined}>
        {season !== null && <SnowFilters />}
        <header className="app-header">
          <h1 className="app-header__title">{t("app.title")}</h1>
          {state.game && (
            <div className="turn-info" role="group" aria-label={t("table.turnInfo")}>
              {phase !== null && <span className="turn-info__phase">{t.optional(`phase.${phase}`, phase)}</span>}
              {activeName !== null && (
                <span className="turn-info__active">
                  {t("table.activePlayer", {
                    name: activeId === state.game.youId ? `${activeName} (${t("table.you")})` : activeName,
                  })}
                </span>
              )}
            </div>
          )}
          {state.room?.puzzle && !tutorial && (
            <span className="app-header__puzzle" title={state.room.puzzle.description ?? state.room.puzzle.name}>
              {t("puzzle.header", { goal: puzzleGoal(t, state.room.puzzle) })}
            </span>
          )}
          {state.room && <span className="app-header__room">{t("lobby.codeShort", { code: state.room.code })}</span>}
          {state.watching && state.game && <span className="app-header__room">{t("watch.youAreWatching")}</span>}
          {!state.room && state.draft?.info && (
            <span className="app-header__room">{t("draft.codeShort", { code: state.draft.info.code })}</span>
          )}
          <span className={`conn conn--${state.connection}`} role="status">
            {t(`conn.${state.connection}`)}
          </span>
          {state.game && tutorial && state.watching === null && (
            <button
              type="button"
              className="button app-header__button"
              aria-pressed={coachOpen}
              onClick={() => setCoachOpen(!coachOpen)}
            >
              {t("tutorial.title")}
            </button>
          )}
          {state.game && state.room?.scenario && (
            <button
              type="button"
              className="button app-header__button"
              aria-pressed={scenarioOpen}
              onClick={() => setScenarioOpen(!scenarioOpen)}
            >
              {t("scenario.toggle")}
            </button>
          )}
          {state.game && (
            <button
              type="button"
              className="button app-header__button"
              aria-pressed={logOpen}
              onClick={() => changeLogOpen(!logOpen)}
            >
              {t("log.toggle")}
            </button>
          )}
          {state.game && !state.gameOver && state.watching === null && !youOut && (
            // Draw offer (phase 049): greyed while your own offer waits for an answer.
            <button
              type="button"
              className="button app-header__button"
              disabled={ownDrawOfferOpen}
              onClick={() => act({ kind: "offerDraw" })}
            >
              {ownDrawOfferOpen ? t("draw.offered") : t("draw.offer")}
            </button>
          )}
          {state.game && !state.gameOver && state.watching === null && !youOut && (
            <button
              type="button"
              className="button button--danger app-header__button"
              onClick={() => setConfirmConcede(true)}
            >
              {t("actions.concede")}
            </button>
          )}
          {state.game && state.watching !== null && (
            <button type="button" className="button app-header__button" onClick={backToStart}>
              {t("watch.leave")}
            </button>
          )}
          {state.game && !state.gameOver && state.watching === null && youOut && (
            <button type="button" className="button app-header__button" onClick={backToStart}>
              {t("actions.leaveTable")}
            </button>
          )}
          <button type="button" className="button app-header__button" onClick={() => setSettingsOpen(true)}>
            {t("settings.title")}
          </button>
        </header>

        <Notices notices={state.notices} onDismiss={(id) => dispatch({ type: "dismissNotice", id })} />

        <main className="app-main" data-panel-bounds="">
          <CardBacksProvider value={cardBackOf}>
            <DeckLookupProvider editor={state.deckEditor} connected={state.connection === "open"} send={send}>
              {main}
            </DeckLookupProvider>
          </CardBacksProvider>
        </main>

        {state.request &&
          !state.request.submitted &&
          !answersOrderItself(auto.orderTriggers, state.request) &&
          (!state.gameOver || state.request.request.kind === "sideboard") && (
            <RequestDialog open={state.request} cards={cards} onSend={send} />
          )}
        {confirmConcede && !state.gameOver && (
          <ConcedeDialog
            onConfirm={() => {
              setConfirmConcede(false);
              act({ kind: "concede" });
            }}
            onBack={() => setConfirmConcede(false)}
          />
        )}
        {state.game && !state.gameOver && drawOfferToAnswer(state.drawOffer, state.game.youId) && (
          <DrawOfferDialog
            offerer={state.game.players.find((p) => p.id === state.drawOffer?.offererId)?.name ?? ""}
            onAnswer={(accept) => act({ kind: "answerDraw", accept })}
          />
        )}
        {state.gameOver && (
          <GameOverDialog
            winner={state.gameOver.winner}
            boardLimit={state.boardLimit}
            youName={youName}
            onNewGame={backToStart}
            note={
              tutorial && state.watching === null
                ? t(state.gameOver.winner === youName ? "tutorial.won" : "tutorial.lost")
                : null
            }
            {...(puzzle !== null &&
              youName !== null && {
                onRetry: () => {
                  backToStart();
                  enterPuzzle({ type: "startPuzzle", playerName: youName, puzzleId: puzzle.id });
                },
              })}
            {...(scenario !== null &&
              youName !== null && {
                onRetry: () => {
                  backToStart();
                  startScenario(youName, state.scenariosOffered ? scenario.name : null);
                },
              })}
            watching={state.watching !== null}
            backToDraft={state.draft !== null}
            match={state.gameOver.match}
            roomFinished={state.room?.phase === "finished"}
            nextGameSent={state.gameOver.nextGameSent}
            onNextGame={() => {
              act({ kind: "nextGame" });
              dispatch({ type: "nextGameSent" });
            }}
          />
        )}
        {scenarioChooser !== null && (
          <ScenarioBrowser
            scenarios={state.scenarios}
            current={scenario?.name ?? null}
            connected={state.connection === "open"}
            onStart={(name) => {
              setScenarioChooser(null);
              if (state.seat !== null) backToStart(); // leaves the scenario being played
              startScenario(scenarioChooser, name);
            }}
            onClose={() => setScenarioChooser(null)}
          />
        )}
        {state.sessionLost && <SessionLostDialog reason={state.sessionLost} onBack={backToStart} />}
        {settingsOpen && (
          <SettingsDialog
            auto={auto}
            onAuto={changeAuto}
            cardImages={cardImages}
            onCardImages={onCardImages}
            standardArt={standardArt}
            onStandardArt={onStandardArt}
            cardNames={cardNames}
            onCardNames={onCardNames}
            imageStyle={imageStyle}
            onImageStyle={onImageStyle}
            keywordIcons={keywordIcons}
            onKeywordIcons={onKeywordIcons}
            keywordIconLayouts={keywordIconLayouts}
            onKeywordIconLayouts={onKeywordIconLayouts}
            backgroundPage={{
              backgrounds,
              look,
              deckColors: owner.colors,
              onBackgrounds: changeBackgrounds,
              brightness,
              onBrightness: changeBrightness,
              blur,
              onBlur: changeBlur,
              opponentHalf,
              onOpponentHalf: changeOpponentHalf,
              cardBack: drawnCardBack(cardBack, owner),
            }}
            timings={timings}
            onTiming={onTiming}
            generalPage={{
              locale,
              onLocale,
              motion,
              onMotion,
              seasonal,
              onSeasonal: changeSeasonal,
              onReload: reloadSettings,
              profile,
            }}
            stackSide={stackSide}
            onStackSide={changeStackSide}
            autoYields={state.gameOver ? [] : (state.game?.autoYields ?? [])}
            onStopAutoYield={(id) => act({ kind: "stopAutoYield", id })}
            handZoom={handZoom}
            onHandZoom={changeHandZoom}
            liftPlayable={liftPlayable}
            onLiftPlayable={changeLiftPlayable}
            drawnPlace={drawnPlace}
            onDrawnPlace={changeDrawnPlace}
            cardBackPage={{ cardBack, onCardBack: changeCardBack, owner }}
            tableOptions={tableOptions}
            onTableOption={changeTableOption}
            soundPage={{
              sound,
              onSound: (next, sample) => {
                changeSound(next);
                player.play(sample); // to hear the new setting
              },
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </div>
    </SeasonContext>
  );
}
