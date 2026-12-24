package forgetable.gateway.server;

import forge.card.MagicColor;
import forge.deck.Deck;
import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.event.GameEvent;
import forge.game.event.GameEventDayTimeChanged;
import forge.game.phase.PhaseType;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbility;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.DrawOfferMessage;
import forge.gamemodes.match.NextGameDecision;
import forge.gamemodes.match.YieldUpdate;
import forge.gamemodes.match.input.Input;
import forge.gamemodes.match.input.InputAttack;
import forge.gamemodes.match.input.InputBlock;
import forge.gamemodes.match.input.InputConfirm;
import forge.gamemodes.match.input.PaymentInfo;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.gui.FThreads;
import forge.gui.control.GameEventForwarder;
import forge.interfaces.IGameController;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.deck.DeckAnalyser;
import forgetable.gateway.forge.AiTips;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.forge.ChoiceFormat;
import forgetable.gateway.forge.InputGate;
import forgetable.gateway.forge.JsonGuiRemote;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ReplyValue;
import forgetable.gateway.protocol.SeatBackground;
import forgetable.gateway.protocol.SeatState;
import forgetable.gateway.protocol.ServerMessage;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.atomic.AtomicReference;

/**
 * One place at a room's table: a human (with a browser connection that may come and go) or the AI.
 *
 * The seat owns everything that must survive a lost connection: the Forge GUI (ProtocolGuiGame +
 * JsonGuiRemote), the action thread, and the last prompt/buttons so a reconnecting browser can be
 * brought up to date. Messages from Forge go through {@link #deliver}, which forwards them to the
 * current connection or drops them while there is none.
 *
 * Fields are changed only while holding the room's lock (see Room); the connection field is
 * "volatile" so the game thread always sees the latest value without taking that lock.
 */
final class Seat {

    static final String HUMAN = "human";
    static final String AI = "ai";

    final int index;
    /** "human" or "ai"; a free human seat becomes "ai" when the host fills it (phase 050). Changed under the room's lock. */
    String kind;

    private final Room room;

    String name;
    Deck deck;
    /** Forge's Commander bracket of bracketDeck, worked out once per deck (see bracket()). */
    private Integer bracket;

    private Deck bracketDeck;
    boolean ready;
    /** The card back the player chose (phase 045), shown to everyone; null = none chosen (the AI never chooses). */
    String cardBack;
    /** The table background the player chose (phase 047), shown to everyone; null = none chosen. */
    SeatBackground background;
    /** SHA-256 of the session token, hex; null for the AI and for a free seat. */
    String tokenHash;
    /** Pending "concede if not back in time" timer while disconnected during a game. */
    ScheduledFuture<?> graceTimer;

    private volatile Session connection;
    private volatile ServerMessage.Prompt lastPrompt;
    private volatile ServerMessage.Buttons lastButtons;
    private volatile ServerMessage.Selection lastSelection;

    private JsonGuiRemote remote;
    private ProtocolGuiGame gui;
    private ExecutorService actions;
    /** The room's gate between the players' actions and Forge's game thread (one per room, see InputGate). */
    private final InputGate inputGate;
    /** Longest time for a tip (FT_TIP_TIMEOUT_MS). */
    private Duration tipLimit;
    /** The prompt for which the others were told about a tip, so that asking again does not tell them twice. */
    private Input tippedPrompt;

    Seat(Room room, int index, String kind) {
        this.room = room;
        this.index = index;
        this.kind = kind;
        this.inputGate = room.inputGate();
    }

    boolean isHuman() {
        return HUMAN.equals(kind);
    }

    boolean isTaken() {
        return name != null;
    }

    Session connection() {
        return connection;
    }

    void setConnection(Session session) {
        this.connection = session;
    }

    SeatState view() {
        boolean connected = !isHuman() || connection != null;
        return new SeatState(index, kind, name, ready, connected, deck != null, cardBack, background, bracket());
    }

    /** Only the number is shown to the others: Forge's reasons name cards of the deck. */
    private Integer bracket() {
        if (deck == null || !room.isCommander()) {
            return null;
        }
        if (bracketDeck != deck) {
            bracketDeck = deck;
            bracket = DeckAnalyser.bracket(deck).bracket();
        }
        return bracket;
    }

    // ------------------------------------------------------------------ Forge wiring

    /**
     * Creates this human's Forge GUI right before the match starts. Threads: messages from the
     * browser arrive on the WebSocket thread; clicks run on this seat's own action thread, because
     * Forge may ask a follow-up question while handling a click (see phase 003).
     */
    ProtocolGuiGame createGui(Duration replyTimeout, Duration tipLimit, ImageRegistry images) {
        this.tipLimit = tipLimit;
        // Anonymous class: an Outbox written down right where it is needed.
        JsonGuiRemote.Outbox outbox = new JsonGuiRemote.Outbox() {
            @Override
            public void send(ServerMessage message) {
                deliver(message);
            }

            @Override
            public void gameOverSent() {
                room.onGameOver();
            }
        };
        remote = new JsonGuiRemote(outbox, replyTimeout, images);
        // Anonymous subclass ("new X(...) { ... }"): ProtocolGuiGame with two methods replaced.
        // Forge's game thread parks in awaitInput; the gate keeps clicks out until it is parked.
        gui = new ProtocolGuiGame(remote) {
            @Override
            public void awaitInput(CountDownLatch done) throws InterruptedException {
                inputGate.awaitInput(done);
            }

            /**
             * Forge's game events for this player (game thread). A desktop GUI shows coin flips from them
             * (FControlGameEventHandler -> showCoinFlip, dice, Chaos Orb); ProtocolGuiGame only packs them for a remote client,
             * so the gateway picks out the flips itself.
             */
            @Override
            public void handleGameEvents(List<GameEvent> events) {
                super.handleGameEvents(events);
                remote.sendPublicEvents(events);
                remote.gameEvents(events); // sounds (phase 049)
                // Day/night (phase 054): a desktop GUI learns it from this event (FControlGameEventHandler ->
                // updateDayTime); here the gateway passes it on the same way. Nothing else in the view changes
                // with it, so the state goes out at once.
                for (GameEvent event : events) {
                    if (event instanceof GameEventDayTimeChanged dayTime) {
                        updateDayTime(dayTime.daytime() ? "Day" : "Night");
                        remote.sendState();
                    }
                }
            }
        };
        remote.attach(gui, CardColors.ofDeck(deck), ChoiceFormat.narrowestFor(deck));
        remote.useGate(inputGate);
        actions = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "seat-actions-" + room.code + "-" + index);
            t.setDaemon(true); // a daemon thread does not keep the JVM alive
            return t;
        });
        return gui;
    }

    /** Game thread, at the end of a game: sends this player's events Forge has collected but not sent yet. */
    void flushGameEvents() {
        ProtocolGuiGame g = gui;
        GameEventForwarder forwarder = g == null ? null : g.getForwarder();
        if (forwarder != null) {
            forwarder.flush();
        }
    }

    /** This seat's Forge GUI (null before the match starts). */
    ProtocolGuiGame gui() {
        return gui;
    }

    /**
     * Everything Forge sends for this player passes here (game thread, action thread or GUI thread), one message at a
     * time. No call from here may wait for the room's lock: a reconnect holds it while it waits for its turn.
     */
    private void deliver(ServerMessage message) {
        synchronized (remote.order()) {
            deliverInOrder(message);
        }
    }

    private void deliverInOrder(ServerMessage message) {
        if (message instanceof ServerMessage.Prompt p) {
            lastPrompt = p;
        } else if (message instanceof ServerMessage.Buttons b) {
            lastButtons = b;
        } else if (message instanceof ServerMessage.Selection s) {
            lastSelection = s;
        } else if (message instanceof ServerMessage.GameOver) {
            lastSelection = null; // nothing to choose any more; a reconnect must not bring it back
        }
        send(message);
        if (index == 0) {
            try {
                room.watchedSeatSent(message); // spectators watch through seat 0 (phase 051)
            } catch (RuntimeException e) {
                // A fault in the spectators' view must never stop the player's game.
                System.err.println("spectator update failed:");
                e.printStackTrace();
            }
        }
    }

    /** Sends to the current browser connection, if any. */
    void send(ServerMessage message) {
        Session s = connection;
        if (s != null) {
            s.send(message);
        }
    }

    /**
     * After a reconnect, under the room's lock: state, open questions, prompt, buttons and selection again. All of it in
     * one piece: what Forge sends meanwhile is newer and comes after it.
     */
    void resync() {
        if (remote == null) {
            return;
        }
        synchronized (remote.order()) {
            remote.resync();
            ServerMessage.Prompt p = lastPrompt;
            ServerMessage.Buttons b = lastButtons;
            if (p != null) {
                send(p);
            }
            if (b != null) {
                send(b);
            }
            ServerMessage.Selection s = lastSelection;
            if (s != null) {
                send(s);
            }
        }
    }

    void onReply(int requestId, ReplyValue value) {
        if (remote == null) {
            throw new RoomException("no_game", "No game is running.");
        }
        try {
            remote.onReply(requestId, value);
        } catch (IllegalArgumentException e) {
            throw new RoomException("invalid_reply", e.getMessage());
        }
    }

    void act(ClientAction action) {
        if (actions == null || actions.isShutdown()) { // shut down: the game could not be started
            send(new ServerMessage.ProtocolError("no_game", "No game is running."));
            return;
        }
        if (action instanceof ClientAction.Concede) {
            concede();
            return;
        }
        if (action instanceof ClientAction.NextGame) {
            room.nextGame(this); // checks the room, then calls nextGame() below
            return;
        }
        if (action instanceof ClientAction.OfferDraw
                || action instanceof ClientAction.AnswerDraw
                || action instanceof ClientAction.ReorderHand) {
            actions.submit(() -> runWhenGameWaits(action));
            return;
        }
        // Remember which prompt the click is for now, on arrival: by the time it runs, an earlier
        // click may have answered that prompt already.
        Input prompt = openPrompt();
        int finishedRequests = remote.finishedRequests();
        actions.submit(() -> {
            // A click can make Forge ask back (ability menu), which blocks this thread. Clicks made beside
            // the open menu pile up here; they must not be carried out once the menu is answered.
            // Neither may a click start anything once the player concedes or leaves behind it.
            boolean besideQuestion = remote.finishedRequests() != finishedRequests;
            if (!besideQuestion && !remote.isGivingUp() || action instanceof ClientAction.SetPhaseStops) {
                runAction(action, prompt);
            }
        });
    }

    /**
     * Concedes for this player (asked to, left the room, or did not come back in time). Forge decides
     * the outcome; afterwards every open question in the room is cancelled so the game thread can finish.
     */
    void concede() {
        if (actions == null) {
            return;
        }
        remote.startGivingUp(); // an open ability menu holds up the action thread: close it first
        actions.submit(() -> {
            remote.givingUpRuns();
            try {
                concedeWhenGameWaits();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt(); // room shut down meanwhile
            }
        });
    }

    /**
     * Action thread: Forge ends the game on this thread when a player concedes, so it must not run beside the
     * game thread (see InputGate): it waits until the game thread waits for someone, then cancels every open
     * question in the room so the game thread can finish.
     */
    private void concedeWhenGameWaits() throws InterruptedException {
        GameView game = gui.getGameView();
        if (game == null) {
            room.cancelOpenRequests();
            return;
        }
        inputGate.runWhenGameWaits(game, room.gameThreadWait(), () -> {
            IGameController controller = gui.getGameController();
            PlayerView you = remote == null ? null : remote.projector().you();
            // With more than two players a player who lost stays at the table (phase 050); conceding again would
            // only change Forge's reason for the loss.
            boolean out = you != null && you.getHasLost();
            if (controller != null && !game.isGameOver() && !out) {
                controller.concede();
            }
            if (othersStillIn(game, you) <= 1) {
                room.cancelOpenRequests(); // the game ends: nobody is asked anything any more
            } else {
                cancelOpenRequests(); // the game goes on for the others, with their open questions
                // Forge's game thread may still wait for this player's input (e.g. their priority). Forge releases
                // such inputs only once the whole game is over (DrawOfferCoordinator.releaseInputQueues), so with
                // three or four players the game would wait for the player who left for ever (found by FuzzTest).
                // Released, the input counts as "pass", and Forge skips a player who lost from then on.
                if (controller instanceof PlayerControllerHuman human) {
                    human.getInputQueue().onGameOver(true);
                }
            }
        });
    }

    /** How many players other than this one have not lost yet (Forge's PlayerView.getHasLost). */
    private static long othersStillIn(GameView game, PlayerView you) {
        if (game.getPlayers() == null) {
            return 0;
        }
        return game.getPlayers().stream()
                .filter(p -> !p.equals(you) && !p.getHasLost())
                .count();
    }

    /**
     * Action thread: draw offers and the hand order (phase 048) change the game outside of any prompt. Forge's
     * DrawOfferCoordinator ends the game on this thread once everybody has accepted, as a concede does, and
     * reorderHand changes the hand zone. So both wait until the game thread waits for someone (InputGate).
     */
    private void runWhenGameWaits(ClientAction action) {
        GameView game = gui.getGameView();
        if (game == null) {
            return;
        }
        try {
            inputGate.runWhenGameWaits(game, room.gameThreadWait(), () -> {
                IGameController controller = gui.getGameController();
                if (controller == null || game.isGameOver()) {
                    return;
                }
                try {
                    if (action instanceof ClientAction.OfferDraw) {
                        controller.drawOfferAction(DrawOfferMessage.Action.OFFER);
                    } else if (action instanceof ClientAction.AnswerDraw a) {
                        controller.drawOfferAction(
                                a.accept() ? DrawOfferMessage.Action.ACCEPT : DrawOfferMessage.Action.DECLINE);
                    } else if (action instanceof ClientAction.ReorderHand a) {
                        reorderHand(controller, a);
                    }
                } catch (RuntimeException e) {
                    System.err.println("action " + action + " failed:");
                    e.printStackTrace();
                    send(new ServerMessage.ProtocolError("action_failed", e.toString()));
                }
                if (game.isGameOver()) {
                    room.cancelOpenRequests(); // a draw was agreed: let the game thread finish, as after a concede
                }
            });
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // room shut down meanwhile
        }
    }

    /** Moves one of this player's hand cards; Forge only changes the order, then the new state goes out. */
    private void reorderHand(IGameController controller, ClientAction.ReorderHand move) {
        PlayerView you = remote.projector().you();
        List<CardView> hand = new ArrayList<>();
        if (you != null && you.getCards(ZoneType.Hand) != null) {
            you.getCards(ZoneType.Hand).forEach(hand::add);
        }
        CardView card = hand.stream()
                .filter(c -> remote.projector().isCardId(move.cardId(), c))
                .findFirst()
                .orElse(null);
        if (card == null) {
            send(new ServerMessage.ProtocolError("unknown_card", "No hand card with id " + move.cardId()));
            return;
        }
        if (move.index() < 0 || move.index() >= hand.size()) {
            send(new ServerMessage.ProtocolError("invalid_index", "No hand position " + move.index()));
            return;
        }
        controller.reorderHand(card, move.index());
        remote.sendState();
    }

    /**
     * Between the games of a match (phase 012): this player is ready for the next game. Forge's HostedMatch
     * starts it once every human has said so (then asks each for their sideboard). Ignored while a game runs
     * and once the match is decided, where Forge would start a game anyway.
     */
    void nextGame() {
        if (actions == null) {
            return;
        }
        actions.submit(() -> {
            IGameController controller = gui.getGameController();
            GameView game = gui.getGameView();
            if (controller != null && game != null && game.isGameOver() && !game.isMatchOver()) {
                try {
                    // Forge ends the old game and starts the next one on this thread: not while the old
                    // game thread still sends that game's last events (both would walk the game graph).
                    inputGate.awaitGameEnded(game, room.gameThreadWait());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
                controller.nextGameDecision(NextGameDecision.CONTINUE);
            }
        });
    }

    /**
     * Gives up the whole match: concedes a running game, then quits (Forge's NextGameDecision.QUIT ends the
     * match for everyone), so nobody waits for a next game.
     */
    void quitMatch() {
        if (actions == null) {
            return;
        }
        remote.startGivingUp(); // as in concede
        actions.submit(() -> {
            remote.givingUpRuns();
            try {
                concedeWhenGameWaits();
                IGameController controller = gui.getGameController();
                GameView game = gui.getGameView();
                if (controller != null) {
                    if (game != null) {
                        inputGate.awaitGameEnded(game, room.gameThreadWait()); // as in nextGame
                    }
                    controller.nextGameDecision(NextGameDecision.QUIT);
                }
                room.cancelOpenRequests();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
    }

    void cancelOpenRequests() {
        if (remote != null) {
            remote.cancelOpenRequests();
        }
    }

    /** Room removed, or its game did not start: release a waiting game thread and stop the action thread. */
    void shutdown() {
        if (remote != null) {
            remote.close();
        }
        if (actions != null) {
            actions.shutdownNow();
        }
        if (graceTimer != null) {
            graceTimer.cancel(false);
        }
    }

    // ------------------------------------------------------------------ actions (action thread)

    /**
     * Forge's current input for this player, or null if Forge is not asking them anything.
     * Forge creates a new Input object for every prompt, so the object identifies the prompt.
     */
    private Input openPrompt() {
        PlayerControllerHuman controller = runningGame();
        return controller == null ? null : controller.getInputQueue().getInput();
    }

    /** Forge's controller of this human while a game is running, otherwise null. */
    PlayerControllerHuman runningGame() {
        if (gui != null
                && gui.getGameView() != null
                && !gui.getGameView().isGameOver()
                && gui.getGameController() instanceof PlayerControllerHuman controller) {
            return controller;
        }
        return null;
    }

    /**
     * A click answers only the prompt that was open when it arrived. Cancel also means something
     * without a prompt: Forge then ends auto-pass. Yield settings always run, but may end an open prompt.
     * All go through the input gate so they never walk the game graph together with Forge's
     * game thread or GUI thread (see InputGate).
     */
    private void runAction(ClientAction action, Input prompt) {
        Runnable afterGuiThread = () -> {
            // Before parking, the game thread queued the prompt's display on the GUI thread
            // (InputProxy → invokeInEdtLater), and that display walks the game graph too.
            // An empty task on the GUI thread returns once everything queued before it is done.
            FThreads.invokeInEdtAndWait(() -> {});
            dispatch(action);
        };
        try {
            if (!answersPrompt(action, prompt)) {
                inputGate.runWithoutWaiting(afterGuiThread);
            } else if (prompt != null) {
                inputGate.runWhenAwaitingInput(() -> openPrompt() == prompt, afterGuiThread);
            } else if (action instanceof ClientAction.Cancel && openPrompt() == null) {
                inputGate.runWithoutWaiting(() -> dispatch(action));
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // room shut down while the action waited
        }
    }

    /**
     * For tests (FuzzBot): Forge's open prompt for this player, once every click that has arrived is handled, the game
     * thread is parked on the prompt and its display is sent; null if Forge asks nothing by then. A Future is a result
     * that comes later: this runs in line behind the clicks, on the thread that handles them.
     */
    Future<Input> settledPrompt() {
        return actions.submit(() -> {
            Input prompt = openPrompt();
            AtomicReference<Input> settled = new AtomicReference<>();
            if (prompt != null) {
                inputGate.runWhenAwaitingInput(() -> openPrompt() == prompt, () -> {
                    FThreads.invokeInEdtAndWait(() -> {}); // as in runAction
                    settled.set(prompt);
                });
            }
            return settled.get();
        });
    }

    /** Clicks that answer Forge's current input; they go through the input gate. */
    private static boolean answersPrompt(ClientAction action, Input prompt) {
        // Passing the turn also ends the attack or block declaration (see dispatch).
        return (action instanceof ClientAction.PassUntilEndOfTurn || action instanceof ClientAction.PassUntil)
                        && isCombatDeclaration(prompt)
                || action instanceof ClientAction.SelectCard
                || action instanceof ClientAction.SelectCards
                || action instanceof ClientAction.AlwaysAnswer
                || action instanceof ClientAction.SelectPlayer
                || action instanceof ClientAction.SelectStackItem
                || action instanceof ClientAction.Ok
                || action instanceof ClientAction.Cancel
                || action instanceof ClientAction.UseMana
                || action instanceof ClientAction.AskTip // does not answer it, but needs the game to stand still
                || action instanceof ClientAction.Undo;
    }

    private static boolean isCombatDeclaration(Input prompt) {
        return prompt instanceof InputAttack || prompt instanceof InputBlock;
    }

    private void dispatch(ClientAction action) {
        IGameController controller = gui.getGameController();
        if (controller == null) {
            send(new ServerMessage.ProtocolError("no_game", "No game is running."));
            return;
        }
        try {
            if (action instanceof ClientAction.SelectCard a) {
                CardView card = remote.projector().findClickableCard(a.cardId());
                if (card == null) {
                    send(new ServerMessage.ProtocolError("unknown_card", "No card with id " + a.cardId()));
                    return;
                }
                controller.selectCard(card, null, null);
            } else if (action instanceof ClientAction.SelectCards a) {
                selectCards(controller, a.cardIds());
            } else if (action instanceof ClientAction.SelectPlayer a) {
                PlayerView player = remote.projector().findPlayer(a.playerId());
                if (player == null) {
                    send(new ServerMessage.ProtocolError("unknown_player", "No player with id " + a.playerId()));
                    return;
                }
                controller.selectPlayer(player, null);
            } else if (action instanceof ClientAction.SelectStackItem a) {
                StackItemView item = remote.projector().findStackItem(a.stackId());
                if (item == null) {
                    send(new ServerMessage.ProtocolError("unknown_stack_item", "No stack item with id " + a.stackId()));
                    return;
                }
                controller.selectStackItem(item);
            } else if (action instanceof ClientAction.Ok) {
                Input prompt = openPrompt();
                if (PaymentInfo.autoForgotTheSacrifice(prompt)) {
                    PaymentInfo.payWithAuto(prompt);
                } else {
                    controller.selectButtonOk();
                }
            } else if (action instanceof ClientAction.Cancel) {
                controller.selectButtonCancel();
            } else if (action instanceof ClientAction.UseMana a) {
                Byte color = manaColor(a.color());
                if (color == null) {
                    send(new ServerMessage.ProtocolError("invalid_color", "Unknown mana color: " + a.color()));
                    return;
                }
                controller.useMana(color);
            } else if (action instanceof ClientAction.Undo) {
                controller.undoLastAction();
            } else if (action instanceof ClientAction.AskTip) {
                askTip();
            } else if (action instanceof ClientAction.SetPhaseStops a) {
                setPhaseStops(controller, a);
            } else if (action instanceof ClientAction.PassUntilEndOfTurn) {
                PlayerView you = remote.projector().you();
                if (you != null) {
                    controller.sendYieldUpdate(new YieldUpdate.SetAutoPassUntilEndOfTurn(you, true));
                    endCombatDeclaration(controller);
                }
            } else if (action instanceof ClientAction.PassUntil a) {
                passUntil(controller, a);
            } else if (action instanceof ClientAction.StopPassUntil) {
                remote.projector().passUntil().stop();
                remote.sendState();
            } else if (action instanceof ClientAction.AlwaysAnswer a) {
                alwaysAnswer(controller, a.yes());
            } else if (action instanceof ClientAction.PassUntilStackEmpty) {
                PlayerView you = remote.projector().you();
                // The last item may have resolved since the click: then there is nothing to pass for.
                if (you != null
                        && gui.getGameView() != null
                        && gui.getGameView().peekStack() != null) {
                    // last argument: an opponent's spell or attack ends it (Forge's "Yield to stack")
                    controller.sendYieldUpdate(new YieldUpdate.StackYield(you, true, true));
                }
            } else if (action instanceof ClientAction.StartAutoYield a) {
                StackItemView item = remote.projector().findStackItem(a.stackId());
                // null = it has just resolved, nothing to do; the state shows whether it worked
                if (item != null && remote.projector().autoYields().start(item)) {
                    remote.sendState();
                }
            } else if (action instanceof ClientAction.StopAutoYield a) {
                remote.projector().autoYields().stop(a.id());
                remote.sendState();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // room shut down while Forge paid
        } catch (RuntimeException e) {
            // The client only gets the short text; the full stack trace goes to the server log.
            System.err.println("action " + action + " failed:");
            e.printStackTrace();
            send(new ServerMessage.ProtocolError("action_failed", e.toString()));
        }
    }

    /**
     * Forge answers only an open priority prompt by itself when it starts to pass. An open attack or block declaration
     * would keep waiting, so confirm it as it stands; Forge asks again if a creature must attack or block.
     */
    private void endCombatDeclaration(IGameController controller) {
        if (isCombatDeclaration(openPrompt())) {
            controller.selectButtonOk();
        }
    }

    /** The first card is the click, the others go along (Forge's desktop client does this for a pile of cards). */
    private void selectCards(IGameController controller, List<Integer> cardIds) {
        List<CardView> cards = new ArrayList<>();
        for (Integer id : cardIds == null ? List.<Integer>of() : cardIds) {
            CardView card = id == null ? null : remote.projector().findClickableCard(id);
            if (card == null) {
                send(new ServerMessage.ProtocolError("unknown_card", "No card with id " + id));
                return;
            }
            cards.add(card);
        }
        if (cards.isEmpty()) {
            send(new ServerMessage.ProtocolError("unknown_card", "No cards"));
            return;
        }
        controller.selectCard(cards.get(0), cards.subList(1, cards.size()), null);
    }

    private void passUntil(IGameController controller, ClientAction.PassUntil a) {
        PlayerView player = remote.projector().findPlayer(a.playerId());
        // singletonList, not List.of: the phase may be missing (null), and phases() then answers null
        Set<PhaseType> phase = phases(Collections.singletonList(a.phase()));
        if (player == null || phase == null) {
            send(new ServerMessage.ProtocolError("invalid_phase", "Unknown player or phase: " + a));
            return;
        }
        if (!remote.projector().passUntil().start(player, phase.iterator().next())) {
            send(new ServerMessage.ProtocolError("invalid_phase", "Forge does not stop there: " + a));
            return;
        }
        endCombatDeclaration(controller);
        remote.sendState();
    }

    /** The open "you may" question: remember the answer first, then give it. Ignored for any other prompt. */
    private void alwaysAnswer(IGameController controller, boolean yes) {
        SpellAbility trigger = remote.askingTrigger();
        if (trigger == null || !(openPrompt() instanceof InputConfirm)) {
            return;
        }
        remote.projector().autoYields().answerAlways(trigger, yes);
        remote.sendState();
        if (yes) {
            controller.selectButtonOk();
        } else {
            controller.selectButtonCancel();
        }
    }

    /** A tip for this player only; the others learn that there was one. */
    private void askTip() {
        PlayerControllerHuman human = runningGame();
        if (human == null || !AiTips.mayAsk(human)) {
            return;
        }
        boolean answered = remote.sendTip(human, tipLimit);
        Input prompt = openPrompt();
        if (answered && prompt != tippedPrompt) {
            tippedPrompt = prompt;
            room.tellOthers(this, new ServerMessage.TipTaken(name));
        }
    }

    /**
     * Phase stops → one Forge SkipPhase per phase and player: skip = the client wants no stop there.
     * "Own turn" are the turns of this seat's player, "opponent turn" those of every other player.
     * Forge itself decides what a skipped phase means (it still asks for attackers, blockers, targets).
     * Exception: Forge always stops after blockers are declared, so a combat trick fits there. Where the player
     * chose no stop, the client passes on at once if Forge finds nothing to cast or activate (JsonGuiRemote).
     */
    private void setPhaseStops(IGameController controller, ClientAction.SetPhaseStops stops) {
        Set<PhaseType> own = phases(stops.ownTurn());
        Set<PhaseType> opponent = phases(stops.opponentTurn());
        PlayerView you = remote.projector().you();
        if (own == null || opponent == null || you == null || gui.getGameView() == null) {
            send(new ServerMessage.ProtocolError("invalid_phase", "Unknown phase or no game view: " + stops));
            return;
        }
        remote.setBlockersStops(
                own.contains(PhaseType.COMBAT_DECLARE_BLOCKERS), opponent.contains(PhaseType.COMBAT_DECLARE_BLOCKERS));
        for (PlayerView player : gui.getGameView().getPlayers()) {
            Set<PhaseType> stopsInTurn = player.equals(you) ? own : opponent;
            for (PhaseType phase : PhaseType.values()) {
                boolean skip = !stopsInTurn.contains(phase) && phase != PhaseType.COMBAT_DECLARE_BLOCKERS;
                if (!remote.projector().passUntil().keepsStop(player, phase, skip)) {
                    controller.sendYieldUpdate(new YieldUpdate.SkipPhase(player, phase, skip));
                }
            }
        }
    }

    /** Phase names → PhaseType values, or null if one is unknown. */
    private static Set<PhaseType> phases(List<String> names) {
        Set<PhaseType> result = EnumSet.noneOf(PhaseType.class);
        for (String name : names == null ? List.<String>of() : names) {
            try {
                result.add(PhaseType.valueOf(name));
            } catch (IllegalArgumentException | NullPointerException e) {
                return null;
            }
        }
        return result;
    }

    private static Byte manaColor(String c) {
        if (c == null) {
            return null;
        }
        return switch (c) {
            case "W" -> MagicColor.WHITE;
            case "U" -> MagicColor.BLUE;
            case "B" -> MagicColor.BLACK;
            case "R" -> MagicColor.RED;
            case "G" -> MagicColor.GREEN;
            case "C" -> MagicColor.COLORLESS;
            default -> null;
        };
    }
}
