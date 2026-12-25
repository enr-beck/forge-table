import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AppHeader } from "./app/AppHeader.tsx";
import { CurrentPage, type AppActions } from "./app/CurrentPage.tsx";
import { GameDialogs } from "./app/GameDialogs.tsx";
import { isTutorial, ownPlayer } from "./app/tableState.ts";
import { useSavedDecks } from "./app/useSavedDecks.ts";
import { useSession } from "./app/useSession.ts";
import { useTableLook } from "./app/useTableLook.ts";
import { useTablePanels } from "./app/useTablePanels.ts";
import { SoundPlayer } from "./audio/soundPlayer.ts";
import { CardBacksProvider } from "./components/CardBacks.tsx";
import { CardImagesProvider } from "./components/CardImages.tsx";
import { CardNamesProvider } from "./components/CardNames.tsx";
import { DeckLookupProvider } from "./components/decks/DeckLookup.tsx";
import { KeywordIconLayoutsSetting, KeywordIconsSetting } from "./components/KeywordIcons.tsx";
import { Notices, SessionLostDialog } from "./components/Overlays.tsx";
import { ScenarioBrowser } from "./components/ScenarioBrowser.tsx";
import { SnowFilters } from "./components/Season.tsx";
import { SettingsProvider, useSettings } from "./components/settings/useSettings.tsx";
import { SettingsDialog } from "./components/SettingsDialog.tsx";
import { answersOrderItself, useAutoOrder } from "./components/useAutoOrder.ts";
import { useGameSounds } from "./components/useGameSounds.ts";
import { reloadDeckStats, rememberPreconTexts } from "./decks/deckStats.ts";
import { reloadFavourites } from "./decks/favourites.ts";
import { useRecordGame } from "./decks/useRecordGame.ts";
import { SAMPLE_COLORS } from "./game/backgrounds.ts";
import { useMotion } from "./game/motion.ts";
import { currentSeason, SeasonContext } from "./game/season.ts";
import { saveSettingsPage } from "./game/settingsPages.ts";
import { soundsForEvents } from "./game/sounds.ts";
import { START_KEYS, storedPlayerName } from "./game/startChoices.ts";
import { type Locale } from "./i18n/index.ts";
import { LocaleProvider } from "./i18n/I18nContext.tsx";
import type { SocketFactory } from "./net/useGateway.ts";
import { gatewayProfiles, type ProfileApi } from "./profile/api.ts";
import { useProfile } from "./profile/useProfile.ts";
import { markSolved } from "./puzzles/puzzles.ts";
import { tutorialAuto } from "./tutorial/steps.ts";

export function App({
  initialLocale,
  createSocket,
  profiles = gatewayProfiles,
}: {
  initialLocale: Locale;
  createSocket?: SocketFactory;
  profiles?: ProfileApi;
}) {
  return (
    <SettingsProvider initialLocale={initialLocale}>
      <SettingsForAll>
        <Shell profiles={profiles} {...(createSocket ? { createSocket } : {})} />
      </SettingsForAll>
    </SettingsProvider>
  );
}

/** The settings that components at any depth read through a context of their own. */
function SettingsForAll({ children }: { children: ReactNode }) {
  const { locale, cardNames, cardImages, standardArt, imageStyle, keywordIcons, keywordIconLayouts, timings, motion } =
    useSettings().settings;
  useMotion(motion);
  return (
    <LocaleProvider value={locale}>
      <CardNamesProvider language={cardNames ?? locale}>
        <CardImagesProvider
          enabled={cardImages}
          standardArt={standardArt}
          style={imageStyle}
          previewDelay={timings.preview}
        >
          <KeywordIconsSetting.Provider value={keywordIcons}>
            <KeywordIconLayoutsSetting.Provider value={keywordIconLayouts}>
              {children}
            </KeywordIconLayoutsSetting.Provider>
          </KeywordIconsSetting.Provider>
        </CardImagesProvider>
      </CardNamesProvider>
    </LocaleProvider>
  );
}

/** Puts the parts in `app/` together: the session with the gateway, header, page and dialogs. */
function Shell({ profiles, createSocket }: { profiles: ProfileApi; createSocket?: SocketFactory }) {
  const { settings, change, reload } = useSettings();
  const { auto, sound } = settings;
  const season = settings.seasonal ? currentSeason() : null;
  // Sounds at the table (phase 049): one player for the tab.
  const [player] = useState(() => new SoundPlayer());
  useEffect(() => player.setSettings(sound), [player, sound]);

  const savedDecks = useSavedDecks();
  const session = useSession({
    decks: savedDecks.decks,
    onGameEvents: (events, youId) => soundsForEvents(events, youId).forEach((kind) => player.play(kind)),
    ...(createSocket ? { createSocket } : {}),
  });
  const { state, send, act, connected } = session;
  const look = useTableLook(session);
  const panels = useTablePanels();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [concedeOpen, setConcedeOpen] = useState(false);
  // The list of test scenarios (phase 066) is open for a player of this name; null = closed.
  const [scenarioChooser, setScenarioChooser] = useState<string | null>(null);

  // Settings and decks kept on the gateway under a personal code (phase 065). What arrives from there is in the
  // browser's storage already; here it is read again. The start page keeps its own fields, so it starts anew.
  const [startPageVersion, setStartPageVersion] = useState(0);
  const profile = useProfile(profiles, connected, (keys) => {
    reload();
    savedDecks.reload();
    reloadFavourites();
    reloadDeckStats();
    if (START_KEYS.some((key) => keys.has(key))) setStartPageVersion((n) => n + 1);
  });

  const actions: AppActions = {
    leave: () => {
      setConcedeOpen(false);
      session.leaveRoom();
    },
    startPuzzle: (playerName, puzzleId) => {
      panels.setCoachOpen(true);
      session.enterPrepared({ type: "startPuzzle", playerName, puzzleId });
    },
    startScenario: (playerName, scenario) => {
      panels.setScenarioOpen(true);
      session.enterPrepared({ type: "startScenario", playerName, scenario });
    },
    chooseScenario: (playerName) => {
      send({ type: "getScenarios" }); // each time it opens: an edited or new file shows without a restart
      setScenarioChooser(playerName);
    },
  };

  // Which of Forge's precons a deck text is, for the wins and losses per deck (phase 071).
  const { preconTexts } = state.deckEditor;
  useEffect(() => rememberPreconTexts(preconTexts), [preconTexts]);
  useRecordGame(state);
  useAutoOrder(auto.orderTriggers, state.request, send);

  const you = ownPlayer(state);
  const youName = you?.name ?? null;
  // A won puzzle (phase 053) counts as solved in this browser; whether it was won is Forge's verdict.
  const puzzle = state.room?.puzzle ?? null;
  const wonPuzzle = puzzle !== null && youName !== null && state.gameOver?.winner === youName ? puzzle.id : null;
  useEffect(() => {
    if (wonPuzzle !== null) markSolved(wonPuzzle);
  }, [wonPuzzle]);

  // Nothing is passed behind the open popup; closing it starts the wait again.
  const activeAuto = useMemo(
    () => (settingsOpen ? { ...auto, autoPass: false, autoEndMain: false } : auto),
    [auto, settingsOpen],
  );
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

  return (
    <SeasonContext value={season}>
      <div className={`app ${state.game ? "app--game" : ""}`} data-season={season ?? undefined}>
        {season !== null && <SnowFilters />}
        <AppHeader
          state={state}
          panels={panels}
          onOfferDraw={() => act({ kind: "offerDraw" })}
          onConcede={() => setConcedeOpen(true)}
          onLeave={actions.leave}
          onSettings={() => setSettingsOpen(true)}
        />

        <Notices notices={state.notices} onDismiss={session.dismissNotice} />

        <main className="app-main" data-panel-bounds="">
          <CardBacksProvider value={look.cardBackOf}>
            <DeckLookupProvider editor={state.deckEditor} connected={connected} send={send}>
              <CurrentPage
                session={session}
                savedDecks={savedDecks}
                look={look}
                panels={panels}
                auto={state.game && isTutorial(state) && !settingsOpen ? tutorialAuto(state.game) : activeAuto}
                actions={actions}
                startPageVersion={startPageVersion}
                onLoadProfile={
                  profile.code === null
                    ? () => {
                        saveSettingsPage("general");
                        setSettingsOpen(true);
                      }
                    : undefined
                }
              />
            </DeckLookupProvider>
          </CardBacksProvider>
        </main>

        <GameDialogs
          session={session}
          actions={actions}
          concedeOpen={concedeOpen}
          onConcedeClosed={() => setConcedeOpen(false)}
        />
        {scenarioChooser !== null && (
          <ScenarioBrowser
            scenarios={state.scenarios}
            current={state.room?.scenario?.name ?? null}
            connected={connected}
            onStart={(name) => {
              setScenarioChooser(null);
              if (state.seat !== null) actions.leave(); // leaves the scenario being played
              actions.startScenario(scenarioChooser, name);
            }}
            onClose={() => setScenarioChooser(null)}
          />
        )}
        {state.sessionLost && <SessionLostDialog reason={state.sessionLost} onBack={actions.leave} />}
        {settingsOpen && (
          <SettingsDialog
            look={look.look}
            // For the pictures in the settings, also before a game.
            owner={{ colors: you?.colors ?? SAMPLE_COLORS, name: youName ?? storedPlayerName() }}
            autoYields={state.gameOver ? [] : (state.game?.autoYields ?? [])}
            onStopAutoYield={(id) => act({ kind: "stopAutoYield", id })}
            onSound={(next, sample) => {
              player.setSettings(next);
              change("sound", next);
              player.play(sample); // to hear the new setting
            }}
            profile={profile}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </div>
    </SeasonContext>
  );
}
