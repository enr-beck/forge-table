import { useState } from "react";
import type { ClientMessage, DraftLog, GameMode, Precon, PuzzleInfo, ScenarioInfo } from "@forge-table/protocol";
import type { SavedDeck } from "../decks/deckStore.ts";
import { storedDeck } from "../decks/storedDeck.ts";
import type { DeckEditorState } from "../game/reducer.ts";
import { DECK_KEY, NAME_KEY, PLAYERS_KEY, storedPlayers, type StartRequest } from "../game/startChoices.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { readStored, writeStored } from "../net/storage.ts";
import { TUTORIAL_ID } from "../tutorial/steps.ts";
import { DeckCardsDialog } from "./decks/DeckCardsDialog.tsx";
import { hasFixedDeck, preconsForMode } from "./decks/modePrecons.ts";
import { PreconBrowser } from "./decks/PreconBrowser.tsx";
import { useDeckViewer } from "./decks/useDeckViewer.ts";
import { usePrecons } from "./decks/usePrecons.ts";
import { StartSeason } from "./Season.tsx";
import { SingleLandscape } from "./SingleLandscape.tsx";
import { AiTile } from "./start/AiTile.tsx";
import { DraftTile, type DraftRequest } from "./start/DraftTile.tsx";
import { Embers } from "./start/Embers.tsx";
import { FriendsTile } from "./start/FriendsTile.tsx";
import { allowsMorePlayers, ModeBar } from "./start/ModeBar.tsx";
import { PlayerDeck } from "./start/PlayerDeck.tsx";
import { PuzzleTile, ReplayTile, ScenariosTile, ScenarioTile, TutorialTile } from "./start/SmallTiles.tsx";
import { useAiDeck } from "./start/useAiDeck.ts";
import { DeckLandscape } from "./TableBackground.tsx";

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
  puzzles,
  onPuzzle,
  scenario,
  onScenario,
  scenarios,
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
  onDraft: (message: DraftRequest) => void;
  /** A pick log file was opened (phase 015). */
  onReplay: (log: DraftLog) => void;
  /** Forge's puzzles as far as the gateway has sent them (phase 053); null = not asked yet. */
  puzzles: readonly PuzzleInfo[] | null;
  /** Starts one of Forge's puzzles (phase 053); getPuzzles goes through onSend. */
  onPuzzle: (playerName: string, puzzleId: string) => void;
  /** The gateway's test scenario (phase 059, dev.sh --scenario), null on a normal gateway. */
  scenario: ScenarioInfo | null;
  /** Starts that scenario against the AI. */
  onScenario: (playerName: string) => void;
  /** The gateway's list of test scenarios (phase 066, dev.sh --scenarios); null = not here yet. */
  scenarios: readonly ScenarioInfo[] | null;
  /** Starts one scenario of that list; missing = the gateway offers none. */
  onStartListed?: (playerName: string, scenario: string) => void;
  /** Opens the place to enter a personal code (phase 065); missing = this browser has one already. */
  onLoadProfile?: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(() => readStored("local", NAME_KEY) ?? "");
  const [deck, setDeck] = useState(storedDeck);
  /** Forge's colours of the chosen deck, for the landscape behind the title; null until Forge has answered. */
  const [deckColors, setDeckColors] = useState<string | null>(null);
  const [players, setPlayers] = useState(storedPlayers);
  /** Seats of a new room: the chosen number in modes with up to four players, else the gateway's two. */
  const seats = allowsMorePlayers(mode) ? players : null;

  const { needList, fetchText } = usePrecons(editor, connected, onSend);
  const viewer = useDeckViewer(fetchText);
  const modePrecons = preconsForMode(editor.precons, mode);
  /** Which deck the precon dialog is choosing; null = closed. */
  const [browsing, setBrowsing] = useState<"player" | "ai" | null>(null);
  const [preconMissing, setPreconMissing] = useState(false);
  const ai = useAiDeck({ mode, savedDecks, modePrecons, fetchText, onMissing: () => setPreconMissing(true) });

  const browse = (target: "player" | "ai") => {
    needList();
    setBrowsing(target);
  };
  const pickPrecon = (precon: Precon) => {
    const target = browsing;
    setBrowsing(null);
    setPreconMissing(false);
    fetchText(precon.id, (text) => {
      if (text === null) setPreconMissing(true);
      else if (target === "player") setDeck(text);
      else ai.takePrecon(precon, text);
    });
  };

  /** Every way in remembers the name; `fallback` stands in for an empty one. */
  const rememberName = (fallback = name) => {
    writeStored("local", NAME_KEY, name);
    return name.trim() === "" ? fallback : name;
  };
  const start = (message: StartRequest["message"], autoReady: boolean) => {
    rememberName();
    writeStored("local", PLAYERS_KEY, String(players));
    writeStored("local", DECK_KEY, deck);
    onStart({ message, deck, autoReady });
  };

  return (
    <div className="start">
      {browsing !== null && (
        <PreconBrowser
          precons={modePrecons}
          formats={editor.formats}
          title={t(browsing === "player" ? "precons.titlePlayer" : "precons.titleAi")}
          action={t(browsing === "player" ? "precons.usePlayer" : "precons.useAi")}
          onPick={pickPrecon}
          onShowCards={viewer.showPrecon}
          onClose={() => setBrowsing(null)}
        />
      )}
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
          {hasFixedDeck(mode) ? (
            <div className="field start__deck-text">
              <span className="field__label start__caps">{t("start.deckHeading")}</span>
              <p>{t(`mode.${mode}Deck`)}</p>
            </div>
          ) : (
            <PlayerDeck
              deck={deck}
              mode={mode}
              savedDecks={savedDecks}
              editor={editor}
              connected={connected}
              onSend={onSend}
              onDeck={setDeck}
              onColors={setDeckColors}
              onShowCards={() => viewer.showText(t("deckCards.titlePlayer"), deck)}
              onChoosePrecon={() => browse("player")}
              onManageDecks={onManageDecks}
            />
          )}
        </div>
      </section>

      <ModeBar
        mode={mode}
        onMode={(next) => {
          onMode(next);
          // No sample deck has a commander: the gateway picks a deck for the mode instead.
          if (next !== "constructed" && ai.source === "random") ai.setSource("default");
        }}
        players={players}
        onPlayers={setPlayers}
      />

      <div className="start__tiles">
        <FriendsTile
          connected={connected}
          onCreate={() =>
            start(
              { type: "createRoom", playerName: name, opponent: "human", aiDeck: null, aiLevel: null, mode, seats },
              false,
            )
          }
          onJoin={(code) => start({ type: "joinRoom", code, playerName: name }, false)}
          onWatch={(code) => {
            rememberName();
            onWatch(code, name);
          }}
        />
        <AiTile
          mode={mode}
          ai={ai}
          savedDecks={savedDecks}
          editor={editor}
          connected={connected}
          preconMissing={preconMissing}
          onSend={onSend}
          onNeedPrecons={needList}
          onChoosePrecon={() => browse("ai")}
          onPlay={(aiDeck, aiLevel) =>
            start({ type: "createRoom", playerName: name, opponent: "ai", aiDeck, aiLevel, mode, seats }, true)
          }
        />
        <DraftTile
          connected={connected}
          name={name}
          onDraft={(message) => {
            rememberName();
            onDraft(message);
          }}
        />
      </div>

      <div className="start__more">
        {scenario && (
          <ScenarioTile
            scenario={scenario}
            connected={connected}
            onStart={() => onScenario(rememberName(t("scenario.defaultName")))}
          />
        )}
        <TutorialTile
          connected={connected}
          onStart={() => onPuzzle(rememberName(t("tutorial.defaultName")), TUTORIAL_ID)}
        />
        <ReplayTile connected={connected} onReplay={onReplay} />
        <PuzzleTile
          connected={connected}
          puzzles={puzzles}
          onSend={onSend}
          onStart={(puzzleId) => onPuzzle(rememberName(), puzzleId)}
        />
        {onStartListed && (
          <ScenariosTile
            connected={connected}
            scenarios={scenarios}
            onSend={onSend}
            onStart={(listed) => onStartListed(rememberName(t("scenario.defaultName")), listed)}
          />
        )}
      </div>
      {!connected && <p className="muted">{t("start.notConnected")}</p>}
      <img className="start__studio" src="/softcap-logo.svg" alt="Soft Cap Games" width={190} height={72} />
    </div>
  );
}
