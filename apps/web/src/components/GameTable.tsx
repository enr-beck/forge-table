import { useEffect, useMemo, useRef, useState } from "react";
import type { CardState, ClientAction, GameState } from "@forge-table/protocol";
import type { ButtonsState, PromptState, SelectionState } from "../game/reducer.ts";
import { combatRoles, selectionMarks } from "../game/marks.ts";
import { tableArrows } from "../game/arrows.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";
import { seats } from "../game/display.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { PlayerArea } from "./PlayerArea.tsx";
import { StackView } from "./StackView.tsx";
import { PromptBar } from "./PromptBar.tsx";
import { PhaseStopsPanel } from "./PhaseStopsPanel.tsx";
import { loadPhaseStops, savePhaseStops, togglePhaseStop } from "../game/phaseStops.ts";

/**
 * The whole table: opponent on top, stack and turn info at the side, you at the bottom, prompt bar below.
 * Highlights and arrows show Forge's selection, combat and stack targets (game/marks.ts, game/arrows.ts).
 */
export function GameTable({
  game,
  prompt,
  buttons,
  selection = null,
  onAction,
  onConcede,
}: {
  game: GameState;
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  selection?: SelectionState | null;
  onAction: (action: ClientAction) => void;
  onConcede: () => void;
}) {
  const t = useT();
  const [tableElement, setTableElement] = useState<HTMLDivElement | null>(null);
  const marks = useMemo(() => selectionMarks(selection), [selection]);
  const roles = useMemo(() => combatRoles(game.combat), [game.combat]);
  const promptCardId = prompt?.cardId ?? null;
  const arrows = useMemo(() => tableArrows(game, selection, promptCardId), [game, selection, promptCardId]);
  const { me, opponent } = seats(game);
  const highlight = prompt?.cardId ?? null;
  const selectCard = (card: CardState) => onAction({ kind: "selectCard", cardId: card.id });
  const selectPlayer = (playerId: number) => onAction({ kind: "selectPlayer", playerId });
  const playerName = (id: number | null) => game.players.find((p) => p.id === id)?.name ?? null;
  const active = playerName(game.activePlayerId);
  const phase = game.phase === null ? null : t.optional(`phase.${game.phase}`, game.phase);

  // Phase stops: saved in this browser, sent to Forge when the table opens and on every change.
  const [stops, setStops] = useState(loadPhaseStops);
  const sendAction = useRef(onAction);
  sendAction.current = onAction;
  useEffect(() => {
    savePhaseStops(stops);
    sendAction.current({ kind: "setPhaseStops", ownTurn: stops.ownTurn, opponentTurn: stops.opponentTurn });
  }, [stops]);

  return (
    <div className="table" ref={setTableElement}>
      {opponent && (
        <PlayerArea
          player={opponent}
          isYou={false}
          isActive={opponent.id === game.activePlayerId}
          highlightCardId={highlight}
          onSelectCard={selectCard}
          onSelectPlayer={selectPlayer}
          marks={marks}
          combatRoles={roles}
        />
      )}
      <aside className="table__side">
        <div className="turn-info" aria-label="turn">
          <span className="turn-info__turn">{t("table.turn", { turn: game.turn })}</span>
          {phase && <span className="turn-info__phase">{phase}</span>}
          {active && (
            <span className="turn-info__active">
              {t("table.activePlayer", { name: game.activePlayerId === game.youId ? `${active} (${t("table.you")})` : active })}
            </span>
          )}
        </div>
        <PhaseStopsPanel
          stops={stops}
          currentPhase={game.phase}
          yourTurn={game.activePlayerId === null || game.youId === null ? null : game.activePlayerId === game.youId}
          onToggle={(side, p) => setStops((s) => togglePhaseStop(s, side, p))}
        />
        <StackView
          stack={game.stack}
          playerName={playerName}
          marks={marks}
          onSelectCard={(cardId) => onAction({ kind: "selectCard", cardId })}
          onSelectStackItem={(stackId) => onAction({ kind: "selectStackItem", stackId })}
        />
      </aside>
      {me && (
        <PlayerArea
          player={me}
          isYou
          isActive={me.id === game.activePlayerId}
          highlightCardId={highlight}
          onSelectCard={selectCard}
          onSelectPlayer={selectPlayer}
          marks={marks}
          combatRoles={roles}
          onUseMana={(color) => onAction({ kind: "useMana", color })}
        />
      )}
      <ArrowLayer arrows={arrows} container={tableElement} layoutKey={game} />
      <PromptBar prompt={prompt} buttons={buttons} onAction={onAction} onConcede={onConcede} />
    </div>
  );
}
