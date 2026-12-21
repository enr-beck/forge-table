import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { CardState, ClientAction, GameState, LogEntry } from "@forge-table/protocol";
import type { ButtonsState, ClientState, PromptState, SelectionState, TipState } from "../game/reducer.ts";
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
import { TurnNotice } from "./TurnNotice.tsx";
import { COIN_FLIP_MS, CoinFlip } from "./CoinFlip.tsx";
import { NOTICE_MS, noticeFor, type NoticeKind } from "../game/notices.ts";
import { PhaseBar } from "./PhaseBar.tsx";
import { loadPhaseStops, savePhaseStops, togglePhaseStop } from "../game/phaseStops.ts";
import { useAutoPay } from "./useAutoPay.ts";
import { useAutoPass } from "./useAutoPass.ts";
import type { StackSide } from "../game/stackSide.ts";
import { HAND_ZOOM_DEFAULT } from "../game/handZoom.ts";
import { AUTO_DEFAULTS, type AutoSettings } from "../game/autoSettings.ts";
import { TABLE_OPTION_DEFAULTS, type TableOptions } from "../game/tableOptions.ts";
import { addSkipped, NO_SKIPPED, onlySkippedLeft, removeSkipped, skipOffers, skippedNow } from "../game/skipCards.ts";
import {
  acceptsDrop,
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
  opponentBackground = backgrounds,
  brightness = BRIGHTNESS_DEFAULT,
  auto = AUTO_DEFAULTS,
  stackSide = "left",
  handZoom = HAND_ZOOM_DEFAULT,
  liftPlayable = true,
  tableOptions = TABLE_OPTION_DEFAULTS,
  gameLog = [],
  coinFlip = null,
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
  /** What the opponent chose for their half (phase 047, game/backgrounds.ts seatLook); default: ours. */
  opponentBackground?: BackgroundLook;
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
  /** Log order and pile order (phase 047). */
  tableOptions?: TableOptions;
  /** Forge's game log of this game (server message gameLog). */
  gameLog?: readonly LogEntry[];
  /** The last coin flip Forge showed; each new id is shown once, for COIN_FLIP_MS. */
  coinFlip?: ClientState["coinFlip"];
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
  // Cards skipped for this turn (phase 047): when only they are left to do something, pass as for autoPass /
  // autoEndMain.
  const [skipped, setSkipped] = useState(NO_SKIPPED);
  const skippedIds = skippedNow(skipped, game.turn);
  const hasPriority = me?.hasPriority ?? false;
  const actionable = selection?.actionableIds ?? [];
  const skippedOnly = prompt?.priority === true && hasPriority && onlySkippedLeft(actionable, skippedIds);
  const ownMain = game.activePlayerId === game.youId && (game.phase === "MAIN1" || game.phase === "MAIN2");
  const extraPass = skippedOnly && game.stack.length > 0;
  const extraEndMain = skippedOnly && game.stack.length === 0 && ownMain;
  const offers = skipOffers(game, actionable);

  // Notices (phase 047): "your turn" and "you have priority" after an opponent's spell or ability; each once per
  // occasion, gone after a moment or with the next action. Not when the client is about to pass anyway.
  const [notice, setNotice] = useState<{ kind: NoticeKind; detail: string | null } | null>(null);
  const autoPassing = buttons !== null && buttons.okEnabled && (extraPass || (auto.autoPass && buttons.autoPass));
  const due = noticeFor(game, hasPriority, autoPassing);
  const dueKey = due?.key ?? null;
  const shownKey = useRef<string | null>(null);
  const noticeDetail = due?.kind === "respond" ? (game.stack[0]?.text ?? null) : null;
  const showNotice = useEffectEvent(() => {
    if (due !== null) setNotice({ kind: due.kind, detail: noticeDetail });
  });
  useEffect(() => {
    if (dueKey === null || dueKey === shownKey.current) return;
    shownKey.current = dueKey;
    showNotice();
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [dueKey]);
  // Coin flips Forge shows: each one once, for a moment; it covers the turn notice meanwhile.
  const [flip, setFlip] = useState<ClientState["coinFlip"]>(null);
  const flipId = coinFlip?.id ?? null;
  const shownFlip = useRef<number | null>(null);
  const showFlip = useEffectEvent(() => setFlip(coinFlip));
  useEffect(() => {
    if (flipId === null || flipId === shownFlip.current) return;
    shownFlip.current = flipId;
    showFlip();
    const timer = window.setTimeout(() => setFlip(null), COIN_FLIP_MS);
    return () => window.clearTimeout(timer);
  }, [flipId]);
  const { noteAction } = useAutoPass(auto, buttons, game.turn, game.phase, perform, {
    pass: extraPass,
    endMain: extraEndMain,
  });
  const act = (action: ClientAction) => {
    setNotice(null);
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
  const [reorderOnly, setReorderOnly] = useState(false);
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
      setReorderOnly(false);
      lift(card, at);
    },
    startReorder: (card, at) => {
      setDragged(card);
      setReorderOnly(true);
      lift(card, at);
    },
    reorderOnly,
    dropInHand: (index) => {
      // Only the order of your own hand: not something the player does in the game, so no auto-pass bookkeeping.
      if (dragged !== null) onAction({ kind: "reorderHand", cardId: dragged.id, index });
      setDragged(null);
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
    accepts: (target) => dragged !== null && !reorderOnly && acceptsDrop(selection, dragged.id, target),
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

  // Only your own spells and abilities on the stack, none of them offered as a target: the stack starts closed
  // (phase 047). Opened again by the next stack that holds something else (key).
  const ownStack =
    game.stack.length > 0 &&
    game.stack.every((s) => s.controllerId === game.youId) &&
    !(selection?.targets ?? []).some((r) => r.kind === "stack");

  // Arrows are measured again when the state changes or the stack changes sides.
  const layoutKey = useMemo(() => ({ game, stackSide }), [game, stackSide]);

  return (
    <div
      className={`table table--stack-${stackSide} ${game.stack.length > 0 ? "table--stack-shown" : ""}`}
      ref={setTableElement}
      onContextMenu={(e) => {
        // Right-click opens a card large (Card); elsewhere on the table no browser menu either, text fields keep it.
        if (!(e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")))
          e.preventDefault();
      }}
    >
      {opponent && (
        <TableBackground side="opponent" colors={opponent.colors} {...opponentBackground} brightness={brightness} />
      )}
      {me && <TableBackground side="you" colors={me.colors} {...backgrounds} brightness={brightness} />}
      {opponent && (
        <PlayerArea
          player={opponent}
          isYou={false}
          graveyardFirst={tableOptions.graveyardFirst}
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
        dayTime={game.dayTime}
        stormCount={game.stormCount}
        extraTurn={game.extraTurn}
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
          graveyardFirst={tableOptions.graveyardFirst}
          handHidden={mulligan}
          drag={drag}
        />
      )}
      <StackView
        key={ownStack ? "own" : "all"}
        collapsed={ownStack}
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
        hasPriority={hasPriority}
        skipOffers={offers.filter((c) => !skippedIds.has(c.id))}
        skipped={offers.filter((c) => skippedIds.has(c.id))}
        onSkip={(cardId) => setSkipped((s) => addSkipped(s, game.turn, cardId))}
        onUnskip={(cardId) => setSkipped((s) => removeSkipped(s, game.turn, cardId))}
        attackers={game.combat?.attackers.length ?? 0}
        blockers={new Set(game.combat?.attackers.flatMap((a) => a.blockerIds)).size}
        handView={mulligan ? <MulliganHand cards={me.hand} marks={marks} onSelectCard={selectCard} /> : null}
        onAction={act}
      />
      {logOpen && (
        <GameLogPanel entries={gameLog} game={game} newestFirst={tableOptions.logNewestFirst} onClose={onCloseLog} />
      )}
      {notice && !mulligan && !flip && <TurnNotice kind={notice.kind} detail={notice.detail} />}
      {flip && <CoinFlip key={flip.id} flip={flip} game={game} />}
      <ArrowLayer arrows={arrows} container={tableElement} layoutKey={layoutKey} />
      {ghost && <DragGhost key={ghost.id} card={ghost} grab={grab} />}
    </div>
  );
}
