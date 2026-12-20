import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { CardState, ClientAction, GameState, LogEntry } from "@forge-table/protocol";
import type { ButtonsState, PromptState, SelectionState, TipState } from "../game/reducer.ts";
import { combatRoles, selectionMarks, withTip } from "../game/marks.ts";
import { tableArrows } from "../game/arrows.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";
import { DragGhost } from "./DragGhost.tsx";
import { seats } from "../game/display.ts";
import { PlayerArea } from "./PlayerArea.tsx";
import { BRIGHTNESS_DEFAULT, DEFAULT_LOOK, type BackgroundLook } from "../game/backgrounds.ts";
import { TableBackground } from "./TableBackground.tsx";
import { StackView } from "./StackView.tsx";
import { PromptBar } from "./PromptBar.tsx";
import { ShownCards } from "./ShownCards.tsx";
import { MulliganHand } from "./MulliganHand.tsx";
import { GameLogPanel } from "./GameLogPanel.tsx";
import { PhaseBar } from "./PhaseBar.tsx";
import { loadPhaseStops, savePhaseStops, togglePhaseStop } from "../game/phaseStops.ts";
import { useAutoPay } from "./useAutoPay.ts";
import { useAutoPass } from "./useAutoPass.ts";
import type { StackSide } from "../game/stackSide.ts";
import { HAND_ZOOM_DEFAULT } from "../game/handZoom.ts";
import { AUTO_DEFAULTS, type AutoSettings } from "../game/autoSettings.ts";
import {
  blockActions,
  blockerCandidates,
  PENDING_TARGET_MS,
  resolvePendingTarget,
  type DragPlay,
  type Grab,
  type PendingTarget,
} from "../game/dragPlay.ts";

/**
 * The whole table, always as high as the window: opponent's half on top, yours below, between them the phases;
 * bottom right Forge's prompt with its buttons, at one edge the stack while something is on it.
 * Highlights and arrows show Forge's selection, combat and stack targets (game/marks.ts, game/arrows.ts).
 */
export function GameTable({
  game,
  prompt,
  buttons,
  selection = null,
  tip = null,
  canTip = false,
  backgrounds = DEFAULT_LOOK,
  brightness = BRIGHTNESS_DEFAULT,
  auto = AUTO_DEFAULTS,
  stackSide = "left",
  handZoom = HAND_ZOOM_DEFAULT,
  liftPlayable = true,
  gameLog = [],
  logOpen = false,
  onCloseLog = () => {},
  onAction,
}: {
  game: GameState;
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  selection?: SelectionState | null;
  /** The tip the player asked for. */
  tip?: TipState | null;
  canTip?: boolean;
  /** Setting "Backgrounds": what is drawn in the players' deck colours. */
  backgrounds?: BackgroundLook;
  /** Setting "Background brightness", in percent. */
  brightness?: number;
  /** What is clicked for the player (settings popup). */
  auto?: AutoSettings;
  /** Setting "Stack": the edge it is shown at. */
  stackSide?: StackSide;
  /** Setting "Enlarge hand cards" in percent. */
  handZoom?: number;
  /** Setting "Lift playable hand cards". */
  liftPlayable?: boolean;
  /** Forge's game log of this game (server message gameLog). */
  gameLog?: readonly LogEntry[];
  /** Whether the log panel is shown (button "Game log" in the header). */
  logOpen?: boolean;
  onCloseLog?: () => void;
  onAction: (action: ClientAction) => void;
}) {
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
  // Keep the opening hand? Which cards go to the bottom? The hand lies large in the question box instead of at the edge.
  const mulligan = (buttons?.mulligan ?? null) !== null && me !== null;
  const playerName = (id: number | null) => game.players.find((p) => p.id === id)?.name ?? null;

  // Drag & drop of hand cards. A target dropped on waits for Forge's target prompt (game/dragPlay.ts).
  const [dragged, setDragged] = useState<CardState | null>(null);
  const [draggedBlocker, setDraggedBlocker] = useState<CardState | null>(null);
  const [grab, setGrab] = useState<Grab>({ x: 0.5, y: 0.5 });
  // The card leaves its place one tick after the drag starts: hidden at once, some browsers would cancel the drag.
  const [liftedId, setLiftedId] = useState<number | null>(null);
  const lift = (card: CardState, at: Grab) => {
    setGrab(at);
    window.setTimeout(() => setLiftedId(card.id), 0);
  };
  const blockers = useMemo(() => blockerCandidates(game, selection, prompt), [game, selection, prompt]);
  const drag: DragPlay = {
    dragged,
    start: (card, at) => {
      setDragged(card);
      lift(card, at);
    },
    end: () => {
      setDragged(null);
      setDraggedBlocker(null);
      setLiftedId(null);
    },
    blockers,
    draggedBlocker,
    startBlock: (card, at) => {
      setDraggedBlocker(card);
      lift(card, at);
    },
    liftedId: dragged !== null || draggedBlocker !== null ? liftedId : null,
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

  // Arrows are measured again when the state changes or the stack changes sides.
  const layoutKey = useMemo(() => ({ game, stackSide }), [game, stackSide]);

  return (
    <div
      className={`table table--stack-${stackSide} ${game.stack.length > 0 ? "table--stack-shown" : ""}`}
      ref={setTableElement}
    >
      {opponent && (
        <TableBackground side="opponent" colors={opponent.colors} {...backgrounds} brightness={brightness} />
      )}
      {me && <TableBackground side="you" colors={me.colors} {...backgrounds} brightness={brightness} />}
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
      <PhaseBar
        turn={game.turn}
        stops={stops}
        currentPhase={game.phase}
        yourTurn={game.activePlayerId === null || game.youId === null ? null : game.activePlayerId === game.youId}
        onToggle={(side, p) => setStops((s) => togglePhaseStop(s, side, p))}
      />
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
          liftPlayable={liftPlayable}
          handHidden={mulligan}
          drag={drag}
        />
      )}
      <StackView
        stack={game.stack}
        playerName={playerName}
        marks={marks}
        onSelectCard={(cardId) => act({ kind: "selectCard", cardId })}
        onSelectStackItem={(stackId) => act({ kind: "selectStackItem", stackId })}
        onPassUntilEmpty={() => act({ kind: "passUntilStackEmpty" })}
        onStartAutoYield={(stackId) => act({ kind: "startAutoYield", stackId })}
      />
      <ShownCards cards={selection?.shownCards ?? []} marks={marks} onSelectCard={selectCard} />
      <PromptBar
        prompt={prompt}
        buttons={buttons}
        tip={tip}
        canTip={canTip}
        phase={game.phase}
        hasPriority={me?.hasPriority ?? false}
        attackers={game.combat?.attackers.length ?? 0}
        blockers={new Set(game.combat?.attackers.flatMap((a) => a.blockerIds)).size}
        handView={mulligan ? <MulliganHand cards={me.hand} marks={marks} onSelectCard={selectCard} /> : null}
        onAction={act}
      />
      {logOpen && <GameLogPanel entries={gameLog} game={game} onClose={onCloseLog} />}
      <ArrowLayer arrows={arrows} container={tableElement} layoutKey={layoutKey} />
      {ghost && <DragGhost key={ghost.id} card={ghost} grab={grab} />}
    </div>
  );
}
