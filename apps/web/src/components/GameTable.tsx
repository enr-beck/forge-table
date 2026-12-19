import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { CardState, ClientAction, GameState } from "@forge-table/protocol";
import type { ButtonsState, PromptState, SelectionState, TipState } from "../game/reducer.ts";
import { combatRoles, selectionMarks, withTip } from "../game/marks.ts";
import { tableArrows } from "../game/arrows.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";
import { DragGhost } from "./DragGhost.tsx";
import { seats } from "../game/display.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { PlayerArea } from "./PlayerArea.tsx";
import type { BackgroundStyle } from "../game/backgrounds.ts";
import { TableBackground } from "./TableBackground.tsx";
import { StackView } from "./StackView.tsx";
import { PromptBar } from "./PromptBar.tsx";
import { PhaseStopsPanel } from "./PhaseStopsPanel.tsx";
import { loadPhaseStops, savePhaseStops, togglePhaseStop } from "../game/phaseStops.ts";
import { useAutoPay } from "./useAutoPay.ts";
import { useAutoPass } from "./useAutoPass.ts";
import type { PanelSide } from "../game/panelSide.ts";
import { HAND_ZOOM_DEFAULT } from "../game/handZoom.ts";
import { AUTO_DEFAULTS, type AutoSettings } from "../game/autoSettings.ts";
import {
  blockActions,
  blockerCandidates,
  PENDING_TARGET_MS,
  resolvePendingTarget,
  type DragPlay,
  type PendingTarget,
} from "../game/dragPlay.ts";

/**
 * The whole table, always as high as the window: opponent's half on top, yours below; on the right
 * turn info, stack, phase stops and – bottom right – Forge's prompt with its buttons.
 * Highlights and arrows show Forge's selection, combat and stack targets (game/marks.ts, game/arrows.ts).
 */
export function GameTable({
  game,
  prompt,
  buttons,
  selection = null,
  tip = null,
  canTip = false,
  backgrounds = "landscapes",
  auto = AUTO_DEFAULTS,
  panelSide = "left",
  handZoom = HAND_ZOOM_DEFAULT,
  onAction,
  onConcede,
}: {
  game: GameState;
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  selection?: SelectionState | null;
  /** The tip the player asked for. */
  tip?: TipState | null;
  canTip?: boolean;
  /** Setting "Backgrounds": what is drawn in the players' deck colours. */
  backgrounds?: BackgroundStyle;
  /** What is clicked for the player (settings popup). */
  auto?: AutoSettings;
  /** Setting "Side bar": the edge it is on. */
  panelSide?: PanelSide;
  /** Setting "Enlarge hand cards" in percent. */
  handZoom?: number;
  onAction: (action: ClientAction) => void;
  onConcede: () => void;
}) {
  const t = useT();
  const [tableElement, setTableElement] = useState<HTMLDivElement | null>(null);
  const marks = useMemo(() => withTip(selectionMarks(selection), tip?.cardId ?? null), [selection, tip]);
  const roles = useMemo(() => combatRoles(game.combat), [game.combat]);
  const promptCardId = prompt?.cardId ?? null;
  const arrows = useMemo(() => tableArrows(game, selection, promptCardId), [game, selection, promptCardId]);
  const { me, opponent } = seats(game);
  const highlight = prompt?.cardId ?? null;
  const pendingTarget = useRef<PendingTarget | null>(null);
  // Everything the player does goes through here: the next action ends the wait for a dropped target,
  // otherwise the next spell would take it (the dropped one may not have had a target at all).
  const perform = (action: ClientAction) => {
    pendingTarget.current = null;
    onAction(action);
  };
  const { noteAction } = useAutoPass(auto, buttons, game.turn, game.phase, perform);
  const act = (action: ClientAction) => {
    noteAction(action);
    perform(action);
  };
  /** For effects: sends without counting as something the player did. */
  const sendAction = useEffectEvent(onAction);
  const selectCard = (card: CardState) => act({ kind: "selectCard", cardId: card.id });
  const selectPlayer = (playerId: number) => act({ kind: "selectPlayer", playerId });
  const playerName = (id: number | null) => game.players.find((p) => p.id === id)?.name ?? null;
  const active = playerName(game.activePlayerId);
  const phase = game.phase === null ? null : t.optional(`phase.${game.phase}`, game.phase);

  // Drag & drop of hand cards. A target dropped on waits for Forge's target prompt (game/dragPlay.ts).
  const [dragged, setDragged] = useState<CardState | null>(null);
  const [draggedBlocker, setDraggedBlocker] = useState<CardState | null>(null);
  const blockers = useMemo(() => blockerCandidates(game, selection, prompt), [game, selection, prompt]);
  const drag: DragPlay = {
    dragged,
    start: setDragged,
    end: () => {
      setDragged(null);
      setDraggedBlocker(null);
    },
    blockers,
    draggedBlocker,
    startBlock: setDraggedBlocker,
    dropOnAttacker: (attackerId) => {
      if (draggedBlocker !== null) blockActions(game, draggedBlocker.id, attackerId).forEach(act);
      setDraggedBlocker(null);
    },
    dropOnBattlefield: () => {
      if (dragged !== null) selectCard(dragged);
      setDragged(null);
    },
    dropOnTarget: (target) => {
      if (dragged !== null) {
        selectCard(dragged); // first: it forgets an older target
        pendingTarget.current = { spellId: dragged.id, target, until: Date.now() + PENDING_TARGET_MS };
      }
      setDragged(null);
    },
  };
  // Only while the card is still where it was: a card that leaves during the drag never reports the drag's end.
  const ghost =
    me?.hand.find((c) => c.id === dragged?.id) ?? me?.battlefield.find((c) => c.id === draggedBlocker?.id) ?? null;
  useEffect(() => {
    const pending = pendingTarget.current;
    if (pending === null) return;
    const { send, done } = resolvePendingTarget(pending, selection, Date.now());
    if (done) pendingTarget.current = null;
    if (send !== null) sendAction(send);
  }, [selection]);

  // Phase stops: saved in this browser, sent to Forge when the table opens and on every change.
  const [stops, setStops] = useState(loadPhaseStops);
  useEffect(() => {
    savePhaseStops(stops);
    sendAction({ kind: "setPhaseStops", ownTurn: stops.ownTurn, opponentTurn: stops.opponentTurn });
  }, [stops]);

  useAutoPay(auto.autoPay, buttons, act);

  // Arrows are measured again when the state changes or the side bar moves.
  const layoutKey = useMemo(() => ({ game, panelSide }), [game, panelSide]);

  return (
    <div className={`table table--side-${panelSide}`} ref={setTableElement}>
      {opponent && <TableBackground side="opponent" colors={opponent.colors} look={backgrounds} />}
      {me && <TableBackground side="you" colors={me.colors} look={backgrounds} />}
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
          drag={drag}
        />
      )}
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
          onUseMana={(color) => act({ kind: "useMana", color })}
          handZoom={handZoom}
          drag={drag}
        />
      )}
      <aside className="table__side">
        <div className="turn-info" aria-label="turn">
          <span className="turn-info__turn">{t("table.turn", { turn: game.turn })}</span>
          {phase && <span className="turn-info__phase">{phase}</span>}
          {active && (
            <span className="turn-info__active">
              {t("table.activePlayer", {
                name: game.activePlayerId === game.youId ? `${active} (${t("table.you")})` : active,
              })}
            </span>
          )}
        </div>
        <StackView
          stack={game.stack}
          playerName={playerName}
          marks={marks}
          onSelectCard={(cardId) => act({ kind: "selectCard", cardId })}
          onSelectStackItem={(stackId) => act({ kind: "selectStackItem", stackId })}
          autoYields={game.autoYields}
          onPassUntilEmpty={() => act({ kind: "passUntilStackEmpty" })}
          onStartAutoYield={(stackId) => act({ kind: "startAutoYield", stackId })}
          onStopAutoYield={(id) => act({ kind: "stopAutoYield", id })}
        />
        <PhaseStopsPanel
          stops={stops}
          currentPhase={game.phase}
          yourTurn={game.activePlayerId === null || game.youId === null ? null : game.activePlayerId === game.youId}
          onToggle={(side, p) => setStops((s) => togglePhaseStop(s, side, p))}
        />
        <PromptBar
          prompt={prompt}
          buttons={buttons}
          tip={tip}
          canTip={canTip}
          phase={game.phase}
          onAction={act}
          onConcede={onConcede}
        />
      </aside>
      <ArrowLayer arrows={arrows} container={tableElement} layoutKey={layoutKey} />
      {ghost && <DragGhost key={ghost.id} card={ghost} />}
    </div>
  );
}
