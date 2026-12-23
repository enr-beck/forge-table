import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { useT } from "../i18n/I18nContext.tsx";
import type { CardState, ClientAction, GameState, LogEntry } from "@forge-table/protocol";
import type { ButtonsState, ClientState, PromptState, SelectionState, TipState } from "../game/reducer.ts";
import { combatRoles, selectionMarks, withTip } from "../game/marks.ts";
import { tableArrows } from "../game/arrows.ts";
import { DrawnCards } from "./DrawnCards.tsx";
import { OpponentDraws } from "./OpponentDraws.tsx";
import { useDrawnCards } from "./useDrawnCards.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";
import { DragGhost } from "./DragGhost.tsx";
import { cardIndex, focusedOpponent, seats } from "../game/display.ts";
import { PlayerArea } from "./PlayerArea.tsx";
import { BRIGHTNESS_DEFAULT, DEFAULT_LOOK, type BackgroundLook } from "../game/backgrounds.ts";
import { TableSeason } from "./Season.tsx";
import { TableBackground } from "./TableBackground.tsx";
import { StackView } from "./StackView.tsx";
import { PromptBar } from "./PromptBar.tsx";
import { ShownCards } from "./ShownCards.tsx";
import { MulliganHand } from "./MulliganHand.tsx";
import { GameLogPanel } from "./GameLogPanel.tsx";
import { TurnNotice } from "./TurnNotice.tsx";
import { COIN_FLIP_MS, CoinFlip } from "./CoinFlip.tsx";
import { DICE_ROLL_MS, DiceRoll } from "./DiceRoll.tsx";
import { CARD_FLIP_MS, CardFlip } from "./CardFlip.tsx";
import { useShownOnce } from "./useShownOnce.ts";
import { noticeFor, type NoticeKind } from "../game/notices.ts";
import { TIMING_DEFAULTS, type Timings } from "../game/timings.ts";
import { PhaseBar } from "./PhaseBar.tsx";
import { DEFAULT_PHASE_STOPS, loadPhaseStops, savePhaseStops, togglePhaseStop } from "../game/phaseStops.ts";
import { useAutoPay } from "./useAutoPay.ts";
import { useAutoPass } from "./useAutoPass.ts";
import type { StackSide } from "../game/stackSide.ts";
import { HAND_ZOOM_DEFAULT } from "../game/handZoom.ts";
import { AUTO_DEFAULTS, type AutoSettings } from "../game/autoSettings.ts";
import type { DrawnPlace } from "../game/drawnCards.ts";
import { TABLE_OPTION_DEFAULTS, type TableOptions } from "../game/tableOptions.ts";
import { addSkipped, NO_SKIPPED, onlySkippedLeft, removeSkipped, skipOffers, skippedNow } from "../game/skipCards.ts";
import {
  acceptsDrop,
  attackActions,
  attackerCandidates,
  blockActions,
  blockerCandidates,
  PENDING_TARGET_MS,
  resolvePendingTarget,
  type DragPlay,
  type Grab,
  type PendingTarget,
} from "../game/dragPlay.ts";

/**
 * The whole table, always as high as the window: the opponents' half on top, yours below, between them the phases;
 * with several opponents (phase 050) they sit side by side in turn order, one of them large (game/display.ts);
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
  backgroundOf,
  brightness = BRIGHTNESS_DEFAULT,
  blur = 0,
  timings = TIMING_DEFAULTS,
  auto = AUTO_DEFAULTS,
  defaultStops = false,
  stackSide = "left",
  handZoom = HAND_ZOOM_DEFAULT,
  liftPlayable = true,
  tableOptions = TABLE_OPTION_DEFAULTS,
  drawnPlace = "center",
  gameLog = [],
  coinFlip = null,
  diceRoll = null,
  cardFlip = null,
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
  /**
   * What an opponent chose for their half (phase 050, game/backgrounds.ts seatLook), by player id; default: ours.
   */
  backgroundOf?: (playerId: number) => BackgroundLook;
  /** Setting "Background brightness", in percent. */
  brightness?: number;
  /** Setting "Blur" of the backgrounds, in percent. */
  blur?: number;
  /** Waiting times (phase 063). */
  timings?: Timings;
  /** What is clicked for the player (settings popup). */
  auto?: AutoSettings;
  /** Start with the default stops and do not remember changes (tutorial, phase 080). */
  defaultStops?: boolean;
  /** Setting "Stack": the edge it is shown at. */
  stackSide?: StackSide;
  /** Setting "Enlarge hand cards" in percent. */
  handZoom?: number;
  /** Setting "Lift playable hand cards". */
  liftPlayable?: boolean;
  /** Log order and pile order (phase 047). */
  tableOptions?: TableOptions;
  /** Setting "Drawn cards": where they are shown large, or not animated at all (also the opponents'). */
  drawnPlace?: DrawnPlace;
  /** Forge's game log of this game (server message gameLog). */
  gameLog?: readonly LogEntry[];
  /** The last coin flip Forge showed; each new id is shown once, for COIN_FLIP_MS. */
  coinFlip?: ClientState["coinFlip"];
  /** The last dice Forge rolled (phase 056); each new id is shown once, for DICE_ROLL_MS. */
  diceRoll?: ClientState["diceRoll"];
  /** The last card Forge flipped onto the battlefield (phase 056); each new id is shown once, for CARD_FLIP_MS. */
  cardFlip?: ClientState["cardFlip"];
  /** Whether the log panel is shown (button "Game log" in the header). */
  logOpen?: boolean;
  onCloseLog?: () => void;
  onAction: (action: ClientAction) => void;
}) {
  const t = useT();
  const [tableElement, setTableElement] = useState<HTMLDivElement | null>(null);
  const marks = useMemo(() => withTip(selectionMarks(selection), tip?.cardId ?? null), [selection, tip]);
  const roles = useMemo(() => combatRoles(game.combat), [game.combat]);
  const promptCardId = prompt?.cardId ?? null;
  const arrows = useMemo(() => tableArrows(game, selection, promptCardId), [game, selection, promptCardId]);
  // A spectator (phase 051) has no seat: the first player sits below, the others above, all hands face down.
  const watching = game.youId === null;
  const seated = seats(game);
  const me = watching ? (game.players[0] ?? null) : seated.me;
  const opponents = watching ? game.players.slice(1) : seated.opponents;
  // Several opponents (phase 050): one is large, the others small beside it. A click on a small one pins it.
  const [pinnedId, setPinnedId] = useState<number | null>(null);
  const [shownId, setShownId] = useState<number | null>(null);
  const chosenPlayer = selection?.chosen.find((r) => r.kind === "player" && r.id !== game.youId)?.id ?? null;
  const focused = focusedOpponent(opponents, pinnedId, game.activePlayerId, chosenPlayer, shownId);
  // Remembered for the next state, so the large opponent only changes for a reason (React: state set during render).
  if ((focused?.id ?? null) !== shownId) setShownId(focused?.id ?? null);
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
  const hasPriority = !watching && (me?.hasPriority ?? false);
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
    if (due !== null && timings.notice > 0) setNotice({ kind: due.kind, detail: noticeDetail });
  });
  useEffect(() => {
    if (dueKey === null || dueKey === shownKey.current) return;
    shownKey.current = dueKey;
    showNotice();
  }, [dueKey]);
  // The timer belongs to the notice on screen, not to the occasion: keyed on dueKey, a stack item that resolved
  // within that time cancelled it and the notice stayed until the next action.
  useEffect(() => {
    if (notice === null) return;
    const timer = window.setTimeout(() => setNotice(null), timings.notice);
    return () => window.clearTimeout(timer);
  }, [notice, timings.notice]);
  // Coin flips, dice and cards flipped onto the battlefield Forge shows: each one once, for a moment; they cover
  // the turn notice meanwhile.
  const flip = useShownOnce(coinFlip, COIN_FLIP_MS);
  const dice = useShownOnce(diceRoll, DICE_ROLL_MS);
  const cardFlipShown = useShownOnce(cardFlip, CARD_FLIP_MS);
  const chance = flip !== null || dice !== null || cardFlipShown !== null;
  const { noteAction } = useAutoPass(
    auto,
    buttons,
    game.turn,
    game.phase,
    perform,
    { pass: extraPass, endMain: extraEndMain },
    timings.autoPass,
  );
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
  const shown = selection?.shownCards ?? [];
  // Cards Forge only reveals (none of them to choose, e.g. Peek) while it asks a question in the middle of the
  // table: shown inside the question box, which would otherwise lie on top of them.
  const revealedInQuestion =
    buttons?.question === true && shown.length > 0 && !shown.some((c) => (selection?.cardIds ?? []).includes(c.id));
  // Cards you draw fly from the library into your hand, shown large on the way.
  const draws = useDrawnCards(game, mulligan || drawnPlace === "off");
  const drawn = me?.hand.filter((c) => draws.shown.includes(c.id)) ?? [];
  const playerName = (id: number | null) => game.players.find((p) => p.id === id)?.name ?? null;

  // Drag & drop of hand cards. A target dropped on waits for Forge's target prompt (game/dragPlay.ts).
  const [dragged, setDragged] = useState<CardState | null>(null);
  const [reorderOnly, setReorderOnly] = useState(false);
  const [draggedCreature, setDraggedCreature] = useState<CardState | null>(null);
  const [grab, setGrab] = useState<Grab>({ x: 0.5, y: 0.5 });
  // The card leaves its place one tick after the drag starts: hidden at once, some browsers would cancel the drag.
  const [liftedId, setLiftedId] = useState<number | null>(null);
  const lift = (card: CardState, at: Grab) => {
    setGrab(at);
    window.setTimeout(() => setLiftedId(card.id), 0);
  };
  const blockers = useMemo(() => blockerCandidates(game, selection, prompt), [game, selection, prompt]);
  const attack = buttons?.attack ?? false;
  const attackers = useMemo(() => attackerCandidates(game, selection, attack), [game, selection, attack]);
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
      if (dragged !== null && me?.hand[index]?.id !== dragged.id)
        onAction({ kind: "reorderHand", cardId: dragged.id, index });
      setDragged(null);
    },
    end: () => {
      setDragged(null);
      setDraggedCreature(null);
      setLiftedId(null);
    },
    blockers,
    attackers,
    draggedCreature,
    startCreatureDrag: (card, at) => {
      setDraggedCreature(card);
      lift(card, at);
    },
    liftedId: dragged !== null || draggedCreature !== null ? liftedId : null,
    dropOnAttacker: (attackerId) => {
      if (draggedCreature !== null) blockActions(game, draggedCreature.id, attackerId).forEach(act);
      setDraggedCreature(null);
    },
    dropOnDefender: (defender) => {
      if (draggedCreature !== null) attackActions(game, draggedCreature.id, defender).forEach(act);
      setDraggedCreature(null);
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
    me?.hand.find((c) => c.id === dragged?.id) ?? me?.battlefield.find((c) => c.id === draggedCreature?.id) ?? null;
  useEffect(() => {
    const pending = pendingTarget.current;
    if (pending === null) return;
    const { send, done } = resolvePendingTarget(pending, selection, Date.now());
    if (done) pendingTarget.current = null;
    if (send !== null) sendAction(send);
  }, [selection]);

  // Phase stops: saved in this browser, sent to Forge when the table opens and on every change.
  const [stops, setStops] = useState(() => (defaultStops ? DEFAULT_PHASE_STOPS : loadPhaseStops()));
  useEffect(() => {
    if (!defaultStops) savePhaseStops(stops);
    sendAction({ kind: "setPhaseStops", ownTurn: stops.ownTurn, opponentTurn: stops.opponentTurn });
  }, [stops, defaultStops]);

  useAutoPay(auto.autoPay, buttons, act);

  const cards = useMemo(() => cardIndex(game), [game]);
  // Only your own spells and abilities on the stack, none of them offered as a target: the stack can be
  // folded. The key opens it again for the next stack and as soon as it holds something else.
  const ownStack =
    game.stack.length > 0 &&
    game.stack.every((s) => s.controllerId === game.youId) &&
    !(selection?.targets ?? []).some((r) => r.kind === "stack");

  // Arrows are measured again when the state changes or the stack changes sides.
  const layoutKey = useMemo(() => ({ game, stackSide }), [game, stackSide]);

  return (
    <div
      className={`table table--stack-${stackSide} ${game.stack.length > 0 ? "table--stack-shown" : ""}`}
      data-panel-bounds=""
      ref={setTableElement}
      onContextMenu={(e) => {
        // Right-click opens a card large (Card); elsewhere on the table no browser menu either, text fields keep it.
        if (!(e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")))
          e.preventDefault();
      }}
    >
      {focused && (
        <TableBackground
          side="opponent"
          colors={focused.colors}
          {...(backgroundOf?.(focused.id) ?? backgrounds)}
          brightness={brightness}
          blur={blur}
        />
      )}
      {me && <TableBackground side="you" colors={me.colors} {...backgrounds} brightness={brightness} blur={blur} />}
      <TableSeason />
      {opponents.length > 0 && (
        <div className={`opponents opponents--${opponents.length}`}>
          {opponents.map((opponent) => {
            const large = opponents.length === 1 || opponent.id === focused?.id;
            return (
              <OpponentSlot
                key={opponent.id}
                name={opponent.name}
                large={large}
                pinned={opponent.id === pinnedId}
                onFocus={() => setPinnedId(opponent.id === pinnedId ? null : opponent.id)}
                single={opponents.length === 1}
              >
                <PlayerArea
                  cardsById={cards}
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
                  compact={!large}
                />
              </OpponentSlot>
            );
          })}
        </div>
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
          cardsById={cards}
          player={me}
          isYou
          isActive={me.id === game.activePlayerId}
          highlightCardId={highlight}
          onSelectCard={selectCard}
          onSelectPlayer={selectPlayer}
          marks={marks}
          combatRoles={roles}
          onAttackPile={(cardIds) => act({ kind: "selectCards", cardIds })}
          onUseMana={(color) => act({ kind: "useMana", color })}
          handZoom={handZoom}
          liftPlayable={liftPlayable}
          graveyardFirst={tableOptions.graveyardFirst}
          handHidden={mulligan}
          handFaceDown={watching}
          arrivingIds={draws.arrivingIds}
          drag={drag}
        />
      )}
      <StackView
        key={ownStack ? "own" : "all"}
        collapsible={ownStack}
        stack={game.stack}
        cards={cards}
        playerName={playerName}
        marks={marks}
        onSelectCard={(cardId) => act({ kind: "selectCard", cardId })}
        onSelectStackItem={(stackId) => act({ kind: "selectStackItem", stackId })}
        onPassUntilEmpty={() => act({ kind: "passUntilStackEmpty" })}
        onStartAutoYield={(stackId) => act({ kind: "startAutoYield", stackId })}
      />
      <ShownCards
        cards={revealedInQuestion ? [] : shown}
        selectable={selection?.cardIds ?? []}
        marks={marks}
        onSelectCard={selectCard}
      />
      {!watching && (
        <PromptBar
          prompt={prompt}
          buttons={buttons}
          tip={tip}
          canTip={canTip}
          phase={game.phase}
          hasPriority={hasPriority}
          game={game}
          skipOffers={offers.filter((c) => !skippedIds.has(c.id))}
          skipped={offers.filter((c) => skippedIds.has(c.id))}
          onSkip={(cardId) => setSkipped((s) => addSkipped(s, game.turn, cardId))}
          onUnskip={(cardId) => setSkipped((s) => removeSkipped(s, game.turn, cardId))}
          attackers={game.combat?.attackers.length ?? 0}
          blockers={new Set(game.combat?.attackers.flatMap((a) => a.blockerIds)).size}
          revealed={revealedInQuestion ? shown : []}
          handView={mulligan ? <MulliganHand cards={me.hand} marks={marks} onSelectCard={selectCard} /> : null}
          onAction={act}
        />
      )}
      {logOpen && (
        <GameLogPanel entries={gameLog} game={game} newestFirst={tableOptions.logNewestFirst} onClose={onCloseLog} />
      )}
      {notice && !mulligan && !chance && !me?.out && <TurnNotice kind={notice.kind} detail={notice.detail} />}
      {chance && (
        <div className="table-chance">
          {flip && <CoinFlip key={`coin-${flip.id}`} flip={flip} game={game} />}
          {dice && <DiceRoll key={`dice-${dice.id}`} roll={dice} />}
          {cardFlipShown && <CardFlip key={`card-${cardFlipShown.id}`} flip={cardFlipShown} />}
        </div>
      )}
      {me?.out && !game.gameOver && (
        <p className="out-notice" role="status">
          {t("table.youAreOut")}
        </p>
      )}
      <ArrowLayer arrows={arrows} container={tableElement} layoutKey={layoutKey} />
      <OpponentDraws game={game} off={mulligan || drawnPlace === "off"} table={tableElement} />
      {drawn.length > 0 && drawnPlace !== "off" && (
        <DrawnCards
          key={draws.key}
          cards={drawn}
          place={drawnPlace}
          time={timings.drawn}
          table={tableElement}
          onLanded={draws.landed}
        />
      )}
      {ghost && <DragGhost key={ghost.id} card={ghost} grab={grab} />}
    </div>
  );
}

/**
 * One opponent's column (phase 050). With several opponents the button above it makes it large (pinned) or lets the
 * table choose again; the small ones keep everything visible, just with smaller cards. Display only.
 */
function OpponentSlot({
  name,
  large,
  pinned,
  single,
  onFocus,
  children,
}: {
  name: string;
  large: boolean;
  pinned: boolean;
  single: boolean;
  onFocus: () => void;
  children: ReactNode;
}) {
  const t = useT();
  if (single) return <>{children}</>;
  return (
    <div className={`opponent-slot ${large ? "opponent-slot--large" : "opponent-slot--small"}`}>
      <button
        type="button"
        className={`opponent-slot__focus ${pinned ? "opponent-slot__focus--pinned" : ""}`}
        aria-pressed={pinned}
        title={pinned ? t("table.unpinOpponent") : t("table.pinOpponent", { name })}
        aria-label={pinned ? t("table.unpinOpponent") : t("table.pinOpponent", { name })}
        onClick={onFocus}
      >
        {pinned ? "📌" : "⤢"}
      </button>
      {children}
    </div>
  );
}
