package forgetable.gateway.server;

import java.time.Duration;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import forge.deck.Deck;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.player.RegisteredPlayer;
import forge.gamemodes.match.HostedMatch;
import forge.gui.interfaces.IGuiGame;
import forge.player.GamePlayerUtil;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.SeatState;
import forgetable.gateway.protocol.ServerMessage;

/**
 * One match for two seats, from lobby to game over.
 *
 * Locking: every method that reads or changes seats is "synchronized" (only one thread at a time
 * may run any of them on the same room). Calls into Forge that may take long or call back into
 * us (starting the match, conceding) run outside the lock or on a seat's action thread.
 */
final class Room {

    enum Phase {
        LOBBY("lobby"), PLAYING("playing"), FINISHED("finished");

        final String json;

        Phase(String json) {
            this.json = json;
        }
    }

    final String code;
    private final GatewaySettings settings;
    private final ScheduledExecutorService timers;
    /** Card image ids for the states; null = images switched off. */
    private final ImageRegistry images;
    private final Seat[] seats = new Seat[2];
    private Phase phase = Phase.LOBBY;
    private long lastActivityMillis = System.currentTimeMillis();
    private long finishedAtMillis;

    Room(String code, String opponentKind, GatewaySettings settings, ScheduledExecutorService timers,
            ImageRegistry images) {
        this.code = code;
        this.settings = settings;
        this.images = images;
        this.timers = timers;
        seats[0] = new Seat(this, 0, Seat.HUMAN);
        seats[1] = new Seat(this, 1, opponentKind);
    }

    // ------------------------------------------------------------------ lobby

    /** Fills seat 1 with the AI and its deck (vs AI rooms only). */
    synchronized void seatAi(Deck aiDeck) {
        seatAi(aiDeck, "AI");
    }

    /** Same with a name, e.g. the AI drafter "AI 3" of a draft (phase 010). */
    synchronized void seatAi(Deck aiDeck, String name) {
        Seat ai = seats[1];
        ai.name = name;
        ai.deck = aiDeck;
        ai.ready = true;
    }

    /** Draft matches (phase 010): the deck was built in the draft and counts as confirmed. */
    synchronized void presetDeck(Seat seat, Deck deck) {
        requireLobby();
        seat.deck = deck;
        seat.ready = true;
    }

    /** Takes the first free human seat. Names are made unique within the room (Forge tells players apart by name). */
    synchronized Seat takeSeat(String playerName, String tokenHash) {
        for (Seat s : seats) {
            if (s.isHuman() && !s.isTaken()) {
                if (phase != Phase.LOBBY) {
                    break;
                }
                s.name = uniqueName(playerName);
                s.tokenHash = tokenHash;
                touch();
                return s;
            }
        }
        throw new RoomException("room_not_found", "No free seat in a room with this code.");
    }

    synchronized ServerMessage.DeckResult setDeck(Seat seat, String deckText) {
        requireLobby();
        touch();
        Deck deck;
        try {
            deck = ForgeDecks.fromText(seat.name, deckText == null ? "" : deckText);
        } catch (IllegalArgumentException e) {
            seat.deck = null;
            seat.ready = false;
            broadcastRoom();
            return new ServerMessage.DeckResult(false, 0, e.getMessage());
        }
        int count = deck.getMain().countAll();
        if (count == 0) {
            seat.deck = null;
            seat.ready = false;
            broadcastRoom();
            return new ServerMessage.DeckResult(false, 0, "The deck is empty.");
        }
        seat.deck = deck;
        seat.ready = false; // a changed deck has to be confirmed again
        broadcastRoom();
        return new ServerMessage.DeckResult(true, count, null);
    }

    /** Returns true if this made every seat ready: the caller then starts the game (outside the lock). */
    synchronized boolean setReady(Seat seat, boolean ready) {
        requireLobby();
        touch();
        if (ready && seat.deck == null) {
            throw new RoomException("no_deck", "Set a valid deck first.");
        }
        seat.ready = ready;
        boolean all = true;
        for (Seat s : seats) {
            all &= s.isTaken() && s.ready && s.deck != null;
        }
        if (all) {
            phase = Phase.PLAYING;
        }
        broadcastRoom();
        return all;
    }

    // ------------------------------------------------------------------ game

    /** Starts the match on its own short-lived thread, so the WebSocket thread is not held up by Forge. */
    void startGameInBackground() {
        Thread t = new Thread(() -> {
            try {
                startGame();
            } catch (RuntimeException e) {
                for (Seat s : seats) {
                    s.send(new ServerMessage.ProtocolError("start_failed", e.toString()));
                }
            }
        }, "room-start-" + code);
        t.setDaemon(true);
        t.start();
    }

    /** Builds the Forge match: one ProtocolGuiGame per human, the AI as Forge AI player. */
    private void startGame() {
        List<RegisteredPlayer> players = new ArrayList<>();
        Map<RegisteredPlayer, IGuiGame> guis = new HashMap<>();
        synchronized (this) {
            for (Seat s : seats) {
                RegisteredPlayer rp = new RegisteredPlayer(s.deck);
                if (s.isHuman()) {
                    rp.setPlayer(GamePlayerUtil.getGuiPlayer(s.name, 0, 0, false));
                    guis.put(rp, s.createGui(Duration.ofSeconds(settings.replyTimeoutSeconds()), images));
                } else {
                    rp.setPlayer(GamePlayerUtil.createAiPlayer(s.name, 1));
                }
                players.add(rp);
            }
        }
        GameRules rules = new GameRules(GameType.Constructed);
        rules.setAppliedVariants(EnumSet.of(GameType.Constructed));
        rules.setGamesPerMatch(1);
        // HostedMatch wires each GUI to its human's PlayerControllerHuman and runs the game on its own thread.
        new HostedMatch().startMatch(rules, EnumSet.of(GameType.Constructed), players, guis, null);
    }

    synchronized void onGameOver() {
        if (phase == Phase.PLAYING) {
            phase = Phase.FINISHED;
            finishedAtMillis = System.currentTimeMillis();
            for (Seat s : seats) {
                if (s.graceTimer != null) {
                    s.graceTimer.cancel(false);
                    s.graceTimer = null;
                }
            }
            broadcastRoom();
        }
    }

    void cancelOpenRequests() {
        for (Seat s : seats) {
            s.cancelOpenRequests();
        }
    }

    // ------------------------------------------------------------------ connections

    /** A browser (new or reconnecting) takes over this seat. A previous connection is replaced. */
    synchronized void attach(Seat seat, Session session, String token) {
        Session old = seat.connection();
        seat.setConnection(session);
        if (old != null && old != session) {
            old.replaced();
        }
        if (seat.graceTimer != null) {
            seat.graceTimer.cancel(false);
            seat.graceTimer = null;
        }
        touch();
        session.send(new ServerMessage.Joined(code, seat.index, token));
        broadcastRoom();
        seat.resync();
    }

    /** The seat's browser connection closed. During a game the seat waits for a resume, then concedes. */
    synchronized void detach(Seat seat, Session session) {
        if (seat.connection() != session) {
            return; // already replaced by a newer connection
        }
        seat.setConnection(null);
        if (phase == Phase.PLAYING && seat.hasGame()) {
            seat.graceTimer = timers.schedule(() -> graceExpired(seat), settings.reconnectGraceSeconds(), TimeUnit.SECONDS);
        }
        broadcastRoom();
    }

    private synchronized void graceExpired(Seat seat) {
        seat.graceTimer = null;
        if (phase == Phase.PLAYING && seat.connection() == null) {
            seat.concede();
        }
    }

    /**
     * The player gives up the seat. Lobby: the seat becomes free again. Game: Forge concedes for them.
     * Returns the token hash that is no longer valid.
     */
    synchronized String leave(Seat seat) {
        String hash = seat.tokenHash;
        seat.setConnection(null);
        seat.tokenHash = null;
        if (phase == Phase.LOBBY) {
            seat.name = null;
            seat.deck = null;
            seat.ready = false;
        } else if (phase == Phase.PLAYING) {
            seat.concede();
        }
        touch();
        broadcastRoom();
        return hash;
    }

    // ------------------------------------------------------------------ cleanup

    /** True if the registry should remove this room now. */
    synchronized boolean isExpired(long nowMillis) {
        return switch (phase) {
            case LOBBY -> nowMillis - lastActivityMillis > settings.roomIdleTimeoutSeconds() * 1000L
                    || !anyHumanTaken();
            case PLAYING -> false; // ends by itself: disconnected players concede after the grace period
            case FINISHED -> nowMillis - finishedAtMillis > settings.roomFinishedTtlSeconds() * 1000L;
        };
    }

    /** Room removed: tells connected players, releases Forge threads. Returns the token hashes to forget. */
    synchronized List<String> close() {
        List<String> hashes = new ArrayList<>();
        for (Seat s : seats) {
            if (s.tokenHash != null) {
                hashes.add(s.tokenHash);
            }
            Session c = s.connection();
            if (c != null) {
                c.send(new ServerMessage.ProtocolError("room_closed", "The room was closed."));
                c.leftRoom();
                s.setConnection(null);
            }
            s.shutdown();
        }
        return hashes;
    }

    // ------------------------------------------------------------------ helpers

    synchronized ServerMessage.Room view() {
        List<SeatState> list = new ArrayList<>();
        for (Seat s : seats) {
            list.add(s.view());
        }
        return new ServerMessage.Room(code, phase.json, list);
    }

    synchronized Phase phase() {
        return phase;
    }

    private void broadcastRoom() {
        ServerMessage.Room view = view();
        for (Seat s : seats) {
            s.send(view);
        }
    }

    private void requireLobby() {
        if (phase != Phase.LOBBY) {
            throw new RoomException("not_in_lobby", "The game has already started.");
        }
    }

    private boolean anyHumanTaken() {
        for (Seat s : seats) {
            if (s.isHuman() && s.isTaken()) {
                return true;
            }
        }
        return false;
    }

    private String uniqueName(String requested) {
        String base = cleanName(requested);
        String name = base;
        int n = 2;
        while (nameTaken(name)) {
            name = base + " " + n++;
        }
        return name;
    }

    private boolean nameTaken(String name) {
        for (Seat s : seats) {
            if (name.equalsIgnoreCase(s.name)) {
                return true;
            }
        }
        return false;
    }

    private void touch() {
        lastActivityMillis = System.currentTimeMillis();
    }

    static String cleanName(String name) {
        String n = name == null ? "" : name.strip();
        if (n.isEmpty()) {
            return "Player";
        }
        return n.length() > 30 ? n.substring(0, 30) : n;
    }
}
