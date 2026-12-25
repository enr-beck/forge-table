package forgetable.gateway.server;

import forge.deck.Deck;
import forge.game.event.GameEvent;
import forge.game.event.GameEventDayTimeChanged;
import forge.gamemodes.match.input.Input;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.gui.control.GameEventForwarder;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.deck.DeckAnalyser;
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
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledFuture;

/**
 * One place at a room's table: a human (with a browser connection that may come and go) or the AI.
 *
 * The seat owns everything that must survive a lost connection: the Forge GUI (ProtocolGuiGame +
 * JsonGuiRemote), the player's actions (SeatActions), and the last prompt/buttons so a reconnecting browser can be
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
    /** When and how this player's clicks reach Forge; null before the game. */
    private volatile SeatActions actions;
    /** The room's gate between the players' actions and Forge's game thread (one per room, see InputGate). */
    private final InputGate inputGate;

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
        actions = new SeatActions(room, this, gui, remote, tipLimit);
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
        SeatActions a = actions;
        if (a == null || a.isShutdown()) { // shut down: the game could not be started
            throw new RoomException("no_game", "No game is running.");
        }
        a.act(action);
    }

    /** Concedes for this player (asked to, left the room, or did not come back in time). */
    void concede() {
        SeatActions a = actions;
        if (a != null) {
            a.concede();
        }
    }

    /** Between the games of a match: this player is ready for the next game. */
    void nextGame() {
        SeatActions a = actions;
        if (a != null) {
            a.nextGame();
        }
    }

    /** Gives up the whole match. */
    void quitMatch() {
        SeatActions a = actions;
        if (a != null) {
            a.quitMatch();
        }
    }

    /** For tests: Forge's controller of this human while a game is running, otherwise null. */
    PlayerControllerHuman runningGame() {
        SeatActions a = actions;
        return a == null ? null : a.runningGame();
    }

    /** For tests: see SeatActions.settledPrompt. */
    Future<Input> settledPrompt() {
        return actions.settledPrompt();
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
            actions.shutdown();
        }
        if (graceTimer != null) {
            graceTimer.cancel(false);
        }
    }
}
