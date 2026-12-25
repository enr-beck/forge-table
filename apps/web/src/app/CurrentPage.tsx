import { useState } from "react";
import { PROTOCOL_VERSION, type GameMode } from "@forge-table/protocol";
import { DeckManager } from "../components/decks/DeckManager.tsx";
import { DraftRatingsProvider } from "../components/draft/DraftRatings.tsx";
import { DraftScreen } from "../components/draft/DraftScreen.tsx";
import { ReplayScreen } from "../components/draft/ReplayScreen.tsx";
import { Lobby } from "../components/Lobby.tsx";
import { useSettings } from "../components/settings/useSettings.tsx";
import { StartFailed } from "../components/StartFailed.tsx";
import { StartScreen } from "../components/StartScreen.tsx";
import { WatchingRoom } from "../components/WatchingRoom.tsx";
import type { AutoSettings } from "../game/autoSettings.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { TablePage } from "./TablePage.tsx";
import type { SavedDecks } from "./useSavedDecks.ts";
import type { Session } from "./useSession.ts";
import type { TableLook } from "./useTableLook.ts";
import type { TablePanels } from "./useTablePanels.ts";

/** What pages and dialogs do that also opens or closes something around them. */
export interface AppActions {
  /** Leaves the room: back to the start page, or to the draft after a drafted match. */
  readonly leave: () => void;
  readonly startPuzzle: (playerName: string, puzzleId: string) => void;
  /** Starts a test scenario: one from the list (phase 066), or with null the one of dev.sh --scenario. */
  readonly startScenario: (playerName: string, scenario: string | null) => void;
  /** Opens the list of test scenarios. */
  readonly chooseScenario: (playerName: string) => void;
}

/** The page the state calls for: the table, a waiting page, the lobby, the draft, the decks or the start page. */
export function CurrentPage({
  session,
  savedDecks,
  look,
  panels,
  auto,
  actions,
  startPageVersion,
  onLoadProfile,
}: {
  session: Session;
  savedDecks: SavedDecks;
  look: TableLook;
  panels: TablePanels;
  /** What is clicked for the player right now. */
  auto: AutoSettings;
  actions: AppActions;
  /** A new number starts the start page anew, so it reads its stored fields again. */
  startPageVersion: number;
  /** Opens the place to enter a personal code (phase 065); missing = this browser has one already. */
  onLoadProfile?: (() => void) | undefined;
}) {
  const t = useT();
  const { settings, change } = useSettings();
  const { tableOptions } = settings;
  const { state, send } = session;
  /** The start page's game mode; not stored, so a reload opens the page with Constructed. */
  const [startMode, setStartMode] = useState<GameMode>("constructed");
  /** The deck list is open instead of the start page. */
  const [decksOpen, setDecksOpen] = useState(false);
  // Card ratings in draft and sealed (phase 058): both switches are table options.
  const draftRatings = {
    show: tableOptions.showRatings,
    sortByRating: tableOptions.sortByRating,
    onSortByRating: (on: boolean) => change("tableOptions", { ...tableOptions, sortByRating: on }),
  };

  if (state.game) {
    return (
      <TablePage
        game={state.game}
        session={session}
        look={look}
        panels={panels}
        auto={auto}
        onChooseScenario={actions.chooseScenario}
      />
    );
  }
  if (state.watching !== null) {
    return <WatchingRoom code={state.watching.roomCode} room={state.room} onLeave={actions.leave} />;
  }
  if (state.room?.phase === "lobby" && state.seat !== null) {
    return (
      <Lobby
        room={state.room}
        seat={state.seat}
        deckResult={state.deckResult}
        initialDeck={session.lobbyDeck}
        savedDecks={savedDecks.decks}
        editor={state.deckEditor}
        connected={session.connected}
        onSend={send}
        onSetDeck={session.sendDeck}
        onReady={(ready) => send({ type: "setReady", ready })}
        onFillWithAi={() => send({ type: "fillWithAi" })}
        onLeave={actions.leave}
      />
    );
  }
  if (state.room?.phase === "finished" && state.seat !== null) {
    return <StartFailed toDraft={state.draft !== null} onLeave={actions.leave} />;
  }
  if (state.entering || state.seat !== null) {
    return <p className="muted">{t("table.waiting")}</p>;
  }
  if (state.draft !== null) {
    return (
      <DraftRatingsProvider value={draftRatings}>
        <DraftScreen
          draft={state.draft}
          sets={state.draftSets}
          deckResult={state.deckResult}
          onSend={send}
          onLeave={session.leaveDraft}
        />
      </DraftRatingsProvider>
    );
  }
  if (state.replay !== null) {
    return (
      <DraftRatingsProvider value={draftRatings}>
        <ReplayScreen log={state.replay.log} replay={state.replay.replay} onClose={session.closeReplay} />
      </DraftRatingsProvider>
    );
  }
  if (state.draftEntering) {
    return <p className="muted">{t("draft.loading")}</p>;
  }
  if (decksOpen) {
    return (
      <DeckManager
        decks={savedDecks.decks}
        editor={state.deckEditor}
        connected={session.connected}
        onDecks={savedDecks.change}
        onSend={send}
        onClose={() => setDecksOpen(false)}
      />
    );
  }
  return (
    <div className="start-page">
      <StartScreen
        key={startPageVersion}
        connected={session.connected}
        mode={startMode}
        onMode={setStartMode}
        savedDecks={savedDecks.decks}
        editor={state.deckEditor}
        onSend={send}
        onManageDecks={() => setDecksOpen(true)}
        onStart={session.enter}
        onWatch={session.watch}
        onDraft={send}
        onReplay={session.openReplay}
        puzzles={state.puzzles}
        onPuzzle={actions.startPuzzle}
        scenario={state.serverScenario}
        {...(onLoadProfile ? { onLoadProfile } : {})}
        onScenario={(playerName) => actions.startScenario(playerName, null)}
        scenarios={state.scenarios}
        {...(state.scenariosOffered ? { onStartListed: actions.startScenario } : {})}
      />
      <p className="muted small">{t("app.protocol", { version: PROTOCOL_VERSION })}</p>
    </div>
  );
}
