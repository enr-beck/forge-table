import { puzzleGoal } from "../components/PuzzleBrowser.tsx";
import { useSettings } from "../components/settings/useSettings.tsx";
import type { ClientState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { isTutorial, ownPlayer } from "./tableState.ts";
import type { TablePanels } from "./useTablePanels.ts";

/** The line at the top: turn, room and connection, and the buttons for the game and the settings. */
export function AppHeader({
  state,
  panels,
  onOfferDraw,
  onConcede,
  onLeave,
  onSettings,
}: {
  state: ClientState;
  panels: TablePanels;
  onOfferDraw: () => void;
  onConcede: () => void;
  onLeave: () => void;
  onSettings: () => void;
}) {
  const t = useT();
  const { settings, change } = useSettings();
  const { logOpen } = settings;
  const tutorial = isTutorial(state);
  // Lost while the others play on (phase 050): watch, or leave without changing the game.
  const youOut = ownPlayer(state)?.out ?? false;
  const ownDrawOfferOpen =
    state.drawOffer !== null && state.drawOffer.result === null && state.drawOffer.offererId === state.game?.youId;
  const activeId = state.game?.activePlayerId ?? null;
  const activeName = state.game?.players.find((p) => p.id === activeId)?.name ?? null;
  const phase = state.game?.phase ?? null;

  return (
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
          aria-pressed={panels.coachOpen}
          onClick={() => panels.setCoachOpen(!panels.coachOpen)}
        >
          {t("tutorial.title")}
        </button>
      )}
      {state.game && state.room?.scenario && (
        <button
          type="button"
          className="button app-header__button"
          aria-pressed={panels.scenarioOpen}
          onClick={() => panels.setScenarioOpen(!panels.scenarioOpen)}
        >
          {t("scenario.toggle")}
        </button>
      )}
      {state.game && (
        <button
          type="button"
          className="button app-header__button"
          aria-pressed={logOpen}
          onClick={() => change("logOpen", !logOpen)}
        >
          {t("log.toggle")}
        </button>
      )}
      {state.game && !state.gameOver && state.watching === null && !youOut && (
        // Draw offer (phase 049): greyed while your own offer waits for an answer.
        <button type="button" className="button app-header__button" disabled={ownDrawOfferOpen} onClick={onOfferDraw}>
          {ownDrawOfferOpen ? t("draw.offered") : t("draw.offer")}
        </button>
      )}
      {state.game && !state.gameOver && state.watching === null && !youOut && (
        <button type="button" className="button button--danger app-header__button" onClick={onConcede}>
          {t("actions.concede")}
        </button>
      )}
      {state.game && state.watching !== null && (
        <button type="button" className="button app-header__button" onClick={onLeave}>
          {t("watch.leave")}
        </button>
      )}
      {state.game && !state.gameOver && state.watching === null && youOut && (
        <button type="button" className="button app-header__button" onClick={onLeave}>
          {t("actions.leaveTable")}
        </button>
      )}
      <button type="button" className="button app-header__button" onClick={onSettings}>
        {t("settings.title")}
      </button>
    </header>
  );
}
