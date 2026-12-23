package forgetable.gateway.server;

import forgetable.gateway.Config;
import forgetable.gateway.deck.CardLookup;
import forgetable.gateway.deck.CardSearch;
import forgetable.gateway.deck.CommanderSuggestions;
import forgetable.gateway.deck.DeckCheck;
import forgetable.gateway.deck.DeckFormats;
import forgetable.gateway.deck.PreconDecks;
import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.draft.DraftThemes;
import forgetable.gateway.draft.ForgeCubes;
import forgetable.gateway.forge.Puzzles;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.List;

/**
 * One browser connection. It may be attached to a seat of a room (after createRoom, joinRoom or
 * resume); the seat, not the connection, is the player – so a player survives a reconnect.
 *
 * Threads: onMessage runs on the WebSocket thread, onClose on GatewayServer's "ws-close" thread, so a connection can
 * close while a message of it still takes a seat (see closed). Game clicks are handed to the seat's action thread;
 * replies go straight to the waiting game thread.
 */
public final class Session {

    /** How the session talks to its WebSocket. Implemented by GatewayServer. */
    public interface Transport {
        void send(ServerMessage message);

        void close(int statusCode, String reason);
    }

    /** WebSocket close code 1008 = "policy violation". */
    static final int POLICY_VIOLATION = 1008;
    /** Extra tokens a wrong room code costs, so guessing codes is slow. */
    private static final int WRONG_CODE_PENALTY = 1;

    private final Transport transport;
    private final RoomRegistry registry;
    private final RateLimiter limiter;
    private final int maxViolations;
    private volatile long lastMessageMillis = System.currentTimeMillis();
    private int violations;
    /**
     * The connection is gone. onClose sets this before it looks for a seat to let go, and whoever takes a seat looks at
     * it afterwards: whichever comes first, one of the two lets go of the seat.
     */
    private volatile boolean closed;

    private volatile Room room;
    private volatile Seat seat;
    /** Watching a room without a seat (phase 051): the room and how the room knows this connection. */
    private volatile Room watchedRoom;

    private volatile Spectator spectator;
    /** Draft seat (phase 010); independent of the room: a drafter keeps it while playing a match. */
    private volatile DraftPod draftPod;

    private volatile DraftSeat draftSeat;

    public Session(Transport transport, RoomRegistry registry, GatewaySettings settings) {
        this.transport = transport;
        this.registry = registry;
        this.limiter = new RateLimiter(settings.rateLimitPerSecond(), settings.rateLimitBurst());
        // After as many rejected messages as the burst size, the client is clearly misbehaving.
        this.maxViolations = settings.rateLimitBurst();
    }

    /**
     * Called for every incoming frame before it is parsed. Returns false if it must be dropped
     * (rate limit); closes the connection after too many dropped messages.
     */
    public boolean allowMessage() {
        lastMessageMillis = System.currentTimeMillis();
        if (limiter.tryTake()) {
            return true;
        }
        violations++;
        if (violations == 1 || violations % 10 == 0) {
            send(new ServerMessage.ProtocolError("rate_limited", "Too many messages; slow down."));
        }
        if (violations >= maxViolations) {
            transport.close(POLICY_VIOLATION, "Rate limit exceeded");
        }
        return false;
    }

    public long lastMessageMillis() {
        return lastMessageMillis;
    }

    public void onMessage(ClientMessage message) {
        try {
            dispatch(message);
        } catch (RoomException e) {
            sendError(e);
        }
    }

    private void sendError(RoomException e) {
        send(new ServerMessage.ProtocolError(e.code(), e.getMessage() == null ? "" : e.getMessage()));
    }

    /** Connection closed: the seat stays (a game waits for a resume, see Room.detach). */
    public void onClose() {
        closed = true;
        stopWatching();
        detachSeat();
        detachDraftSeat();
    }

    private void detachSeat() {
        Room r = room;
        Seat s = seat;
        if (r != null && s != null) {
            r.detach(s, this);
        }
        room = null;
        seat = null;
    }

    private void detachDraftSeat() {
        DraftPod p = draftPod;
        DraftSeat ds = draftSeat;
        if (p != null && ds != null) {
            p.detach(ds, this);
        }
        draftPod = null;
        draftSeat = null;
    }

    public void send(ServerMessage message) {
        transport.send(message);
    }

    void close(int statusCode, String reason) {
        transport.close(statusCode, reason);
    }

    /** Another connection resumed this seat (e.g. a second tab): this one is told and closed. */
    void replaced() {
        room = null;
        seat = null;
        send(new ServerMessage.ProtocolError("replaced", "This seat was opened in another window."));
        transport.close(1000, "Replaced by another connection");
    }

    /** The room was removed; the connection stays open but has no seat anymore (and watches nothing). */
    void leftRoom() {
        room = null;
        seat = null;
        watchedRoom = null;
        spectator = null;
    }

    private void stopWatching() {
        Room r = watchedRoom;
        Spectator sp = spectator;
        watchedRoom = null;
        spectator = null;
        if (r != null && sp != null) {
            r.unwatch(sp);
        }
    }

    /** Another connection resumed this draft seat: this one is told and closed. */
    void draftReplaced() {
        draftPod = null;
        draftSeat = null;
        send(new ServerMessage.ProtocolError("draft_replaced", "This draft seat was opened in another window."));
        transport.close(1000, "Replaced by another connection");
    }

    /** The draft was removed; the connection stays open. */
    void leftDraft() {
        draftPod = null;
        draftSeat = null;
    }

    /** A drafted match starts (phase 010): a previous match of this connection is left (conceded) first. */
    void enterMatch(RoomRegistry.Membership m) {
        Room r = room;
        Seat s = seat;
        if (r != null && s != null) {
            room = null;
            seat = null;
            registry.leave(r, s);
        }
        enter(m);
    }

    // ------------------------------------------------------------------ dispatch

    private void dispatch(ClientMessage message) {
        if (message instanceof ClientMessage.Ping) {
            send(new ServerMessage.Pong());
        } else if (message instanceof ClientMessage.CreateRoom m) {
            requireNoSeat();
            enter(registry.create(m.playerName(), m.opponent(), m.aiDeck(), m.aiLevel(), m.mode(), m.seats()));
        } else if (message instanceof ClientMessage.StartPuzzle m) {
            requireNoSeat();
            RoomRegistry.Membership puzzle = registry.startPuzzle(m.playerName(), m.puzzleId());
            enter(puzzle);
            if (puzzle.room().setReady(puzzle.seat(), true)) {
                puzzle.room().startGameInBackground();
            }
        } else if (message instanceof ClientMessage.StartScenario m) {
            requireNoSeat();
            RoomRegistry.Membership scenario = registry.startScenario(m.playerName(), m.scenario());
            enter(scenario);
            if (scenario.room().setReady(scenario.seat(), true)) {
                scenario.room().startGameInBackground();
            }
        } else if (message instanceof ClientMessage.GetPuzzles) {
            send(new ServerMessage.Puzzles(Puzzles.list()));
        } else if (message instanceof ClientMessage.GetScenarios) {
            send(new ServerMessage.Scenarios(registry.scenarios()));
        } else if (message instanceof ClientMessage.FillWithAi) {
            registry.fillWithAi(requireRoom(), requireSeat());
        } else if (message instanceof ClientMessage.JoinRoom m) {
            requireNoSeat();
            try {
                enter(registry.join(m.code(), m.playerName()));
            } catch (RoomException e) {
                limiter.penalize(WRONG_CODE_PENALTY);
                throw e;
            }
        } else if (message instanceof ClientMessage.WatchRoom m) {
            requireNoSeat();
            if (watchedRoom != null) {
                throw new RoomException("already_watching", "This connection already watches a room.");
            }
            try {
                // The room sends watching and the game first; the spectator must be known here before the next
                // message from this connection, which arrives on this same thread.
                watchedRoom = registry.watch(m.code(), m.playerName(), this, sp -> spectator = sp);
                if (closed) {
                    stopWatching();
                }
            } catch (RoomException e) {
                limiter.penalize(WRONG_CODE_PENALTY);
                throw e;
            }
        } else if (message instanceof ClientMessage.Resume m) {
            requireNoSeat();
            try {
                enter(registry.resume(m.token()));
            } catch (RoomException e) {
                limiter.penalize(WRONG_CODE_PENALTY);
                throw e;
            }
        } else if (message instanceof ClientMessage.SetDeck m) {
            send(requireRoom().setDeck(requireSeat(), m.deck()));
        } else if (message instanceof ClientMessage.SetReady m) {
            Room r = requireRoom();
            if (r.setReady(requireSeat(), m.ready())) {
                r.startGameInBackground();
            }
        } else if (message instanceof ClientMessage.SetCardBack m) {
            requireRoom().setCardBack(requireSeat(), m.cardBack());
        } else if (message instanceof ClientMessage.SetBackground m) {
            requireRoom().setBackground(requireSeat(), m.style(), m.motif());
        } else if (message instanceof ClientMessage.LeaveRoom && watchedRoom != null) {
            stopWatching();
        } else if (message instanceof ClientMessage.LeaveRoom) {
            Room r = requireRoom();
            Seat s = requireSeat();
            room = null;
            seat = null;
            registry.leave(r, s);
        } else if (message instanceof ClientMessage.Action m) {
            requireSeat().act(m.action());
        } else if (message instanceof ClientMessage.Reply m) {
            requireSeat().onReply(m.requestId(), m.value());
        } else if (!dispatchDeckEditor(message)) {
            dispatchDraft(message);
        }
    }

    /** Card search, deck check (phase 016), card lookup (phase 041) and Forge's precons (phase 033); need no room or draft. False = not one of them. */
    private boolean dispatchDeckEditor(ClientMessage message) {
        if (message instanceof ClientMessage.SearchCards m) {
            if (m.suggestFor() == null) {
                searchCards(m);
            } else {
                // May ask a website, which can take seconds: on a thread of its own, so this connection keeps
                // answering.
                registry.suggestionThread().execute(() -> {
                    try {
                        searchCards(m);
                    } catch (RoomException e) {
                        sendError(e);
                    }
                });
            }
        } else if (message instanceof ClientMessage.GetDeckFormats) {
            send(new ServerMessage.DeckFormats(DeckFormats.names()));
        } else if (message instanceof ClientMessage.CheckDeck m) {
            send(DeckCheck.check(m.checkId(), m.deck(), m.format()));
        } else if (message instanceof ClientMessage.CheckDeckFormats m) {
            List<ServerMessage.LegalFormats> results = new ArrayList<>();
            for (ClientMessage.DeckToCheck d : m.decks() == null ? List.<ClientMessage.DeckToCheck>of() : m.decks()) {
                DeckCheck.Legality legality = DeckCheck.legality(d.deck());
                results.add(new ServerMessage.LegalFormats(
                        d.id(),
                        legality.formats(),
                        DeckCheck.colors(d.deck()),
                        legality.unknownCards(),
                        legality.problems(),
                        legality.formatProblems(),
                        legality.analysis(),
                        legality.bracket()));
            }
            send(new ServerMessage.DeckLegality(results));
        } else if (message instanceof ClientMessage.GetPrecons) {
            send(new ServerMessage.Precons(PreconDecks.infos()));
        } else if (message instanceof ClientMessage.LookupCards m) {
            send(new ServerMessage.CardLookup(CardLookup.lookup(m.names(), registry.images())));
        } else if (message instanceof ClientMessage.LoadDeckLink m) {
            registry.deckLinks().start(m.link(), this::send);
        } else if (message instanceof ClientMessage.GetPreconDeck m) {
            send(new ServerMessage.PreconDeck(m.id(), m.id() == null ? null : PreconDecks.text(m.id())));
        } else {
            return false;
        }
        return true;
    }

    private void searchCards(ClientMessage.SearchCards m) {
        CardSearch.Result result;
        ClientMessage.SuggestFor deck = m.suggestFor();
        CommanderSuggestions.Suggestions suggestions = deck == null
                ? null
                : CommanderSuggestions.forDeck(
                        deck.commanders() == null ? List.of() : deck.commanders(),
                        deck.inDeck() == null ? List.of() : deck.inDeck(),
                        m.format());
        int cap = Config.cardSearchLimit();
        int limit = m.limit() <= 0 ? cap : Math.min(m.limit(), cap);
        int offset = Math.max(0, m.offset());
        try {
            result = CardSearch.search(
                    m.query(), m.colors(), m.format(), suggestions, offset, limit, registry.images(), m.germanNames());
        } catch (IllegalArgumentException e) {
            throw new RoomException("unknown_format", e.getMessage());
        }
        ServerMessage.Suggested suggested = suggestions == null
                ? null
                : new ServerMessage.Suggested(
                        suggestions.commanders(), suggestions.withoutData(), suggestions.sources());
        send(new ServerMessage.CardSearch(
                m.searchId(), offset, result.cards(), result.more(), result.total(), suggested));
    }

    private void dispatchDraft(ClientMessage message) {
        if (message instanceof ClientMessage.ReplayDraft m) {
            registry.replays().start(m.log(), this::send);
        } else if (message instanceof ClientMessage.GetDraftSets) {
            send(new ServerMessage.DraftSets(
                    DraftSets.cached(), registry.draftSettings().defaultSet(), ForgeCubes.list(), DraftThemes.list()));
        } else if (message instanceof ClientMessage.CreateDraft m) {
            requireNoDraft();
            enterDraft(registry.createDraft(
                    m.playerName(),
                    m.format(),
                    m.bestOf(),
                    m.setCode(),
                    m.seed(),
                    m.seats(),
                    m.setMode(),
                    m.setCodes()));
        } else if (message instanceof ClientMessage.JoinDraft m) {
            requireNoDraft();
            try {
                enterDraft(registry.joinDraft(m.code(), m.playerName()));
            } catch (RoomException e) {
                limiter.penalize(WRONG_CODE_PENALTY);
                throw e;
            }
        } else if (message instanceof ClientMessage.ResumeDraft m) {
            requireNoDraft();
            try {
                enterDraft(registry.resumeDraft(m.token()));
            } catch (RoomException e) {
                limiter.penalize(WRONG_CODE_PENALTY);
                throw e;
            }
        } else if (message instanceof ClientMessage.ConfigureDraft m) {
            requireDraft()
                    .configure(
                            requireDraftSeat(),
                            m.format(),
                            m.bestOf(),
                            m.setCode(),
                            m.seed(),
                            m.keepSeed(),
                            m.seats(),
                            m.setMode(),
                            m.setCodes(),
                            m.cube(),
                            m.theme());
        } else if (message instanceof ClientMessage.StartDraft) {
            requireDraft().start(requireDraftSeat());
        } else if (message instanceof ClientMessage.DraftPickMessage m) {
            requireDraft().pick(requireDraftSeat(), m.step(), m.index());
        } else if (message instanceof ClientMessage.HandToAi m) {
            requireDraft().handToAi(requireDraftSeat(), m.seat());
        } else if (message instanceof ClientMessage.SubmitDraftDeck m) {
            send(requireDraft().submitDeck(requireDraftSeat(), m.main(), m.lands()));
        } else if (message instanceof ClientMessage.SuggestLands m) {
            send(requireDraft().suggestLands(requireDraftSeat(), m.main()));
        } else if (message instanceof ClientMessage.SuggestDeck) {
            send(requireDraft().suggestDeck(requireDraftSeat()));
        } else if (message instanceof ClientMessage.ChooseOpponent m) {
            requireDraft().chooseOpponent(requireDraftSeat(), m.seat());
        } else if (message instanceof ClientMessage.LeaveDraft) {
            DraftPod p = requireDraft();
            DraftSeat s = requireDraftSeat();
            draftPod = null;
            draftSeat = null;
            registry.leaveDraft(p, s);
        }
    }

    private void enterDraft(RoomRegistry.DraftMembership m) {
        draftPod = m.pod();
        draftSeat = m.seat();
        m.pod().attach(m.seat(), this, m.token());
        if (closed) {
            detachDraftSeat();
        }
    }

    private void requireNoDraft() {
        if (draftSeat != null) {
            throw new RoomException(
                    "already_in_draft", "This connection already has a draft seat. Send leaveDraft first.");
        }
    }

    private DraftPod requireDraft() {
        DraftPod p = draftPod;
        if (p == null) {
            throw new RoomException("no_draft", "Create or join a draft first.");
        }
        return p;
    }

    private DraftSeat requireDraftSeat() {
        DraftSeat s = draftSeat;
        if (s == null) {
            throw new RoomException("no_draft", "Create or join a draft first.");
        }
        return s;
    }

    private void enter(RoomRegistry.Membership m) {
        room = m.room();
        seat = m.seat();
        m.room().attach(m.seat(), this, m.token());
        if (closed) {
            detachSeat(); // from now on the seat waits for a resume, as after any lost connection
        }
    }

    private void requireNoSeat() {
        if (watchedRoom != null) {
            throw new RoomException("already_watching", "This connection watches a room. Send leaveRoom first.");
        }
        if (seat != null) {
            throw new RoomException("already_in_room", "This connection already has a seat. Send leaveRoom first.");
        }
    }

    private Room requireRoom() {
        Room r = room;
        if (r == null) {
            throw new RoomException("no_room", "Create or join a room first.");
        }
        return r;
    }

    private Seat requireSeat() {
        Seat s = seat;
        if (s == null) {
            throw new RoomException("no_room", "Create or join a room first.");
        }
        return s;
    }
}
