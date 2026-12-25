import type { GameState } from "@forge-table/protocol";
import { GameTable } from "../components/GameTable.tsx";
import { ScenarioGuide } from "../components/ScenarioGuide.tsx";
import { useSettings } from "../components/settings/useSettings.tsx";
import type { AutoSettings } from "../game/autoSettings.ts";
import { disconnectedOpponents } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { TutorialCoach } from "../tutorial/TutorialCoach.tsx";
import { isTutorial, ownPlayer } from "./tableState.ts";
import type { Session } from "./useSession.ts";
import type { TableLook } from "./useTableLook.ts";
import type { TablePanels } from "./useTablePanels.ts";

const ignoreAction = () => {};

/** The running game, with the tutorial's notes or a test scenario's guide over it. */
export function TablePage({
  game,
  session,
  look,
  panels,
  auto,
  onChooseScenario,
}: {
  game: GameState;
  session: Session;
  look: TableLook;
  panels: TablePanels;
  /** What is clicked for the player right now. */
  auto: AutoSettings;
  onChooseScenario: (playerName: string) => void;
}) {
  const t = useT();
  const { settings, change } = useSettings();
  const { state } = session;
  const away = disconnectedOpponents(state);
  const tutorial = isTutorial(state);
  const youName = ownPlayer(state)?.name ?? null;

  return (
    <>
      {away.map((s) => (
        <p key={s.seat} className="banner" role="status">
          {t("table.opponentAway", { name: s.name ?? "" })}
        </p>
      ))}
      <GameTable
        backgrounds={look.look}
        backgroundOf={look.backgroundOf}
        brightness={settings.brightness}
        blur={settings.blur}
        timings={settings.timings}
        auto={auto}
        defaultStops={tutorial}
        stackSide={settings.stackSide}
        handZoom={settings.handZoom}
        liftPlayable={settings.liftPlayable}
        tableOptions={settings.tableOptions}
        drawnPlace={settings.drawnPlace}
        game={game}
        prompt={state.prompt}
        buttons={state.buttons}
        selection={state.selection}
        tip={state.tip}
        canTip={state.canTip}
        gameLog={state.gameLog}
        coinFlip={state.coinFlip}
        diceRoll={state.diceRoll}
        cardFlip={state.cardFlip}
        logOpen={settings.logOpen}
        onCloseLog={() => change("logOpen", false)}
        // Spectators (phase 051) only look: nothing they click goes to the gateway.
        onAction={state.watching ? ignoreAction : session.act}
      />
      {tutorial && panels.coachOpen && state.watching === null && !state.gameOver && (
        <TutorialCoach
          game={game}
          prompt={state.prompt}
          buttons={state.buttons}
          selection={state.selection}
          onClose={() => panels.setCoachOpen(false)}
        />
      )}
      {state.room?.scenario && panels.scenarioOpen && (
        <ScenarioGuide
          scenario={state.room.scenario}
          onClose={() => panels.setScenarioOpen(false)}
          {...(state.scenariosOffered && youName !== null ? { onChoose: () => onChooseScenario(youName) } : {})}
        />
      )}
    </>
  );
}
