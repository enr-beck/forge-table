package forgetable.gateway.server;

import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.item.PaperCard;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.draft.DraftEngine;
import forgetable.gateway.draft.DraftSeeds;
import forgetable.gateway.draft.DraftSetList;
import forgetable.gateway.draft.DraftTips;
import forgetable.gateway.draft.SealedPools;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftSeatState;
import forgetable.gateway.protocol.MatchResult;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * One booster draft or sealed event (phase 012) for 2 to 8 seats, from lobby through picking (draft only)
 * to deck building, pairing and the standings of the matches played.
 * The picking itself is DraftEngine (Forge's BoosterDraft in lockstep); this class handles people:
 * seats, connections, the host, the pick timer, who sees what, and starting matches.
 *
 * Hidden information: a seat's pack and pool are only ever sent to that seat; everyone else sees
 * counts (DraftSeatState). The pick log, which names every pick, is sent when the draft is over.
 * The seed is as secret as the packs, because anybody can look them up with it (a second pod, a replay):
 * see visibleSeed.
 *
 * Locking: every method that reads or changes the pod is "synchronized". Forge's draft calls are
 * fast (milliseconds), so they run under the lock too.
 */
final class DraftPod {

    enum Phase {
        LOBBY("lobby"),
        DRAFTING("drafting"),
        BUILDING("building");

        final String json;

        Phase(String json) {
            this.json = json;
        }
    }

    final String code;
    private final GatewaySettings settings;
    private final DraftSettings draftSettings;
    private final ScheduledExecutorService timers;
    private final ImageRegistry images;
    private final RoomRegistry registry;
    private final List<DraftSeat> seats = new ArrayList<>();
    /** Finished matches, oldest first (phase 012). */
    private final List<MatchResult> results = new ArrayList<>();

    private int host;
    /** The host's choices; fixed once the draft has started. */
    private DraftOptions options;
    /** Sealed pools (null in the lobby and for drafts). */
    private SealedPools sealed;

    private Phase phase = Phase.LOBBY;
    private DraftEngine engine;
    private ScheduledFuture<?> pickTimer;
    private long pickDeadlineMillis;
    private boolean logSent;
    private long lastActivityMillis = System.currentTimeMillis();

    DraftPod(
            String code,
            DraftOptions options,
            GatewaySettings settings,
            DraftSettings draftSettings,
            ScheduledExecutorService timers,
            ImageRegistry images,
            RoomRegistry registry) {
        this.code = code;
        this.options = options;
        this.settings = settings;
        this.draftSettings = draftSettings;
        this.timers = timers;
        this.images = images;
        this.registry = registry;
        resize(options.seatCount());
    }

    // ------------------------------------------------------------------ lobby

    synchronized DraftSeat takeSeat(String playerName, String tokenHash) {
        if (phase == Phase.LOBBY) {
            for (DraftSeat s : seats) {
                if (!s.isTaken()) {
                    s.name = uniqueName(playerName);
                    s.tokenHash = tokenHash;
                    if (!seats.get(host).isTaken()) {
                        host = s.index;
                    }
                    touch();
                    return s;
                }
            }
        }
        throw new RoomException("draft_not_found", "No free seat in a draft with this code.");
    }

    synchronized void configure(DraftSeat by, ClientMessage.ConfigureDraft message) {
        requirePhase(Phase.LOBBY, "The draft has already started.");
        requireHost(by);
        DraftOptions changed = options.changed(message, draftSettings);
        for (int i = changed.seatCount(); i < seats.size(); i++) {
            if (seats.get(i).isTaken()) {
                throw new RoomException("bad_seats", "Seat " + (i + 1) + " is taken.");
            }
        }
        options = changed;
        resize(options.seatCount());
        touch();
        broadcast();
    }

    /**
     * Free seats become AI seats. Draft: Forge deals the packs, AI seats make their first picks.
     * Sealed: every seat opens its boosters and the pod goes straight to deck building.
     */
    synchronized void start(DraftSeat by) {
        requirePhase(Phase.LOBBY, "The draft has already started.");
        requireHost(by);
        options.requireEnoughCards();
        List<DraftLogSeat> logSeats = new ArrayList<>();
        int ai = 0;
        for (DraftSeat s : seats) {
            if (!s.isTaken()) {
                s.kind = Seat.AI;
                s.name = "AI " + (++ai);
            }
            logSeats.add(new DraftLogSeat(s.index, s.kind, s.name));
        }
        touch();
        if (options.isSealed()) {
            sealed = new SealedPools(options.sets(), options.seed(), seats.size());
            phase = Phase.BUILDING;
            for (DraftSeat s : seats) {
                if (!s.isHuman()) {
                    s.deck = sealed.aiDeck(s.index);
                }
            }
            broadcast();
            for (DraftSeat s : seats) {
                sendCards(s);
            }
            return;
        }
        engine = new DraftEngine(options.sets(), options.seed(), logSeats);
        phase = Phase.DRAFTING;
        afterPicks(0);
    }

    // ------------------------------------------------------------------ picking

    synchronized void pick(DraftSeat seat, int step, int index) {
        requirePhase(Phase.DRAFTING, "The draft is not running.");
        int before = engine.step();
        try {
            engine.pick(seat.index, step, index);
        } catch (DraftEngine.PickException e) {
            throw new RoomException(e.code(), e.getMessage());
        }
        touch();
        afterPicks(before);
    }

    /** The host (or anyone while the host is away) lets the AI pick for an absent player until they return. */
    synchronized void handToAi(DraftSeat by, int seatIndex) {
        requirePhase(Phase.DRAFTING, "The draft is not running.");
        DraftSeat host = seats.get(this.host);
        if (by.index != this.host && host.connection() != null && !host.left) {
            throw new RoomException("not_host", "Only the host can do this.");
        }
        DraftSeat target = seatAt(seatIndex);
        if (!target.isHuman() || target.connection() != null) {
            throw new RoomException("bad_seat", "Only the seat of a player who is away can be handed to the AI.");
        }
        int before = engine.step();
        engine.setAuto(target.index, true);
        touch();
        afterPicks(before);
    }

    /** Pick timer ran out: Forge's AI picks for everyone who has not picked yet in that step. */
    private synchronized void timerExpired(int step) {
        pickTimer = null;
        if (phase != Phase.DRAFTING || engine.step() != step) {
            return;
        }
        for (DraftSeat s : seats) {
            if (s.isHuman() && engine.step() == step && !engine.hasPicked(s.index)) {
                engine.autoPick(s.index);
            }
        }
        afterPicks(step);
    }

    /** After any pick: new step = new timer and packs for all; draft over = building phase; always tell everyone. */
    private void afterPicks(int stepBefore) {
        if (engine.isFinished()) {
            cancelTimer();
            phase = Phase.BUILDING;
            for (DraftSeat s : seats) {
                if (!s.isHuman()) {
                    s.deck = engine.aiDeck(s.index);
                }
            }
        } else if (engine.step() != stepBefore) {
            startTimer();
        }
        broadcast();
        for (DraftSeat s : seats) {
            sendCards(s);
        }
        if (phase == Phase.BUILDING && !logSent) {
            logSent = true;
            for (DraftSeat s : seats) {
                s.send(new ServerMessage.DraftLogMessage(engine.log()));
            }
        }
    }

    private void startTimer() {
        cancelTimer();
        int seconds = draftSettings.pickTimerSeconds();
        if (seconds > 0) {
            int step = engine.step();
            pickDeadlineMillis = System.currentTimeMillis() + seconds * 1000L;
            pickTimer = timers.schedule(() -> timerExpired(step), seconds, TimeUnit.SECONDS);
        }
    }

    private void cancelTimer() {
        if (pickTimer != null) {
            pickTimer.cancel(false);
            pickTimer = null;
        }
    }

    // ------------------------------------------------------------------ building and pairing

    /** Deck from pool indices plus basic lands; the rest of the pool is the sideboard. Forge checks the limited rules. */
    synchronized ServerMessage.DeckResult submitDeck(DraftSeat seat, List<Integer> main, List<Integer> lands) {
        requirePhase(Phase.BUILDING, "Decks are built after the draft.");
        Deck deck = builderFor(seat).build(seat.name, main, lands);
        String problem = DeckFormat.Limited.getDeckConformanceProblem(deck);
        int count = deck.getMain().countAll();
        touch();
        if (problem != null) {
            seat.deck = null;
            seat.opponent = null;
            broadcast();
            return new ServerMessage.DeckResult(false, count, problem);
        }
        seat.deck = deck;
        broadcast();
        return new ServerMessage.DeckResult(true, count, null);
    }

    /** Forge's suggestion for the basic lands of a deck with these pool cards, as in its desktop deck editor. */
    synchronized ServerMessage.SuggestedLands suggestLands(DraftSeat seat, List<Integer> main) {
        requirePhase(Phase.BUILDING, "Decks are built after the draft.");
        return builderFor(seat).suggestLands(main);
    }

    /** The deck Forge's AI would build from the seat's own pool (phase 061); asking again gives the same deck. */
    synchronized ServerMessage.SuggestedDeck suggestDeck(DraftSeat seat) {
        requirePhase(Phase.BUILDING, "Decks are built after the draft.");
        touch();
        return builderFor(seat).suggestDeck(DraftSeeds.derive(options.seed(), "suggest-deck", seat.index));
    }

    private PoolDeckBuilder builderFor(DraftSeat seat) {
        String landSetCode = sealed != null ? sealed.landSetCode() : engine.landSetCode();
        return new PoolDeckBuilder(pool(seat.index), landSetCode, options.isCube());
    }

    /**
     * The player wants to play this seat. An AI seat: a match starts at once (its Forge deck). A person:
     * the match starts when both have chosen each other and both are here. null withdraws the choice.
     */
    synchronized void chooseOpponent(DraftSeat seat, Integer target) {
        requirePhase(Phase.BUILDING, "Matches start after the draft.");
        touch();
        if (target == null) {
            seat.opponent = null;
            broadcast();
            return;
        }
        DraftSeat other = seatAt(target);
        if (other == seat) {
            throw new RoomException("bad_seat", "Choose another seat.");
        }
        if (seat.deck == null) {
            throw new RoomException("no_deck", "Build a deck first.");
        }
        if (!other.isHuman()) {
            seat.opponent = null;
            broadcast();
            registry.startDraftMatch(
                    seat.connection(),
                    seat.name,
                    seat.deck,
                    null,
                    other.name,
                    other.deck,
                    options.gameType(),
                    options.bestOf(),
                    resultListener(seat.index, other.index));
            return;
        }
        if (other.left) {
            throw new RoomException("bad_seat", "This player has left the draft.");
        }
        seat.opponent = target;
        if (other.opponent != null
                && other.opponent == seat.index
                && other.deck != null
                && seat.connection() != null
                && other.connection() != null) {
            seat.opponent = null;
            other.opponent = null;
            broadcast();
            registry.startDraftMatch(
                    seat.connection(),
                    seat.name,
                    seat.deck,
                    other.connection(),
                    other.name,
                    other.deck,
                    options.gameType(),
                    options.bestOf(),
                    resultListener(seat.index, other.index));
            return;
        }
        broadcast();
    }

    /** Room seat 0 = draft seat a, room seat 1 = draft seat b (see RoomRegistry.startDraftMatch). */
    private Room.ResultListener resultListener(int a, int b) {
        return (winsA, winsB, winner) ->
                recordResult(new MatchResult(a, b, winsA, winsB, winner == null ? null : winner == 0 ? a : b));
    }

    /** A match of this pod ended (package-private for tests). */
    synchronized void recordResult(MatchResult result) {
        results.add(result);
        touch();
        broadcast();
    }

    /** The seat's cards: its picks (draft) or its opened boosters (sealed). */
    private List<PaperCard> pool(int seat) {
        if (sealed != null) {
            return sealed.pool(seat);
        }
        return engine == null ? List.of() : engine.pool(seat);
    }

    // ------------------------------------------------------------------ connections

    /** A browser (new or reconnecting) takes over the seat; an older connection is replaced. */
    synchronized void attach(DraftSeat seat, Session session, String token) {
        Session old = seat.connection();
        seat.setConnection(session);
        if (old != null && old != session) {
            old.draftReplaced();
        }
        touch();
        session.send(new ServerMessage.DraftJoined(code, seat.index, token));
        if (phase == Phase.DRAFTING && engine.isAuto(seat.index) && !seat.left) {
            int before = engine.step();
            engine.setAuto(seat.index, false); // back in control
            afterPicks(before);
        } else {
            broadcast();
            sendCards(seat);
        }
        if (phase == Phase.BUILDING && engine != null) {
            session.send(new ServerMessage.DraftLogMessage(engine.log()));
        }
    }

    synchronized void detach(DraftSeat seat, Session session) {
        if (seat.connection() != session) {
            return;
        }
        seat.setConnection(null);
        broadcast();
    }

    /**
     * The player gives up the seat. Lobby: the seat is free again (the host role moves on).
     * Drafting: the AI picks for the seat from now on. Returns the token hash that is no longer valid.
     */
    synchronized String leave(DraftSeat seat) {
        String hash = seat.tokenHash;
        seat.tokenHash = null;
        seat.setConnection(null);
        if (phase == Phase.LOBBY) {
            seat.name = null;
        } else {
            seat.left = true;
            seat.opponent = null;
            seat.deck = null;
            for (DraftSeat s : seats) {
                if (s.opponent != null && s.opponent == seat.index) {
                    s.opponent = null;
                }
            }
        }
        if (seat.index == host) {
            if (phase == Phase.LOBBY && options.seedTyped()) {
                // The host who leaves knows this seed and could look up the packs; the next host must not learn it.
                options = options.withNewSeed();
            }
            for (DraftSeat s : seats) {
                if (s.isHuman() && s.isTaken() && !s.left) {
                    host = s.index;
                    break;
                }
            }
        }
        touch();
        if (phase == Phase.DRAFTING) {
            int before = engine.step();
            engine.setAuto(seat.index, true);
            afterPicks(before);
            return hash;
        }
        broadcast();
        return hash;
    }

    // ------------------------------------------------------------------ cleanup

    /** Lobby: idle or empty. Later: no player connected for the idle time, or everyone left. */
    synchronized boolean isExpired(long nowMillis) {
        boolean idle = nowMillis - lastActivityMillis > settings.roomIdleTimeoutSeconds() * 1000L;
        boolean anyone = false;
        boolean anyoneHere = false;
        for (DraftSeat s : seats) {
            if (s.isHuman() && s.isTaken() && !s.left) {
                anyone = true;
                anyoneHere |= s.connection() != null;
            }
        }
        return !anyone || (idle && !anyoneHere) || (phase == Phase.LOBBY && idle);
    }

    /** Pod removed: tells connected players, stops the timer. Returns the token hashes to forget. */
    synchronized List<String> close() {
        cancelTimer();
        List<String> hashes = new ArrayList<>();
        for (DraftSeat s : seats) {
            if (s.tokenHash != null) {
                hashes.add(s.tokenHash);
            }
            Session c = s.connection();
            if (c != null) {
                c.send(new ServerMessage.ProtocolError("draft_closed", "The draft was closed."));
                c.leftDraft();
                s.setConnection(null);
            }
        }
        return hashes;
    }

    // ------------------------------------------------------------------ views

    /**
     * What this seat may know of the seed (16 hex digits), null = nothing. Lobby: only the host, and only a seed they
     * typed. While drafting: nobody. After the last pick of a draft: everybody, as in the pick log. Sealed: nobody
     * till the pod is closed, because players choose freely whom they play and how often, so no match is surely the
     * last one.
     */
    private String visibleSeed(DraftSeat to) {
        boolean visible = phase == Phase.LOBBY
                ? options.seedTyped() && to.index == host
                : phase == Phase.BUILDING && sealed == null;
        return visible ? DraftSeeds.format(options.seed()) : null;
    }

    /** The pod as this seat may see it. */
    synchronized ServerMessage.Draft view(DraftSeat to) {
        List<DraftSeatState> list = new ArrayList<>();
        for (DraftSeat s : seats) {
            boolean connected = !s.isHuman() || s.connection() != null;
            int picks = pool(s.index).size();
            boolean picking = phase == Phase.DRAFTING && !engine.hasPicked(s.index);
            boolean auto = engine != null && s.isHuman() && engine.isAuto(s.index);
            list.add(new DraftSeatState(
                    s.index, s.kind, s.name, connected, auto, picks, picking, s.deck != null, s.opponent));
        }
        DraftSetList sets = options.sets();
        int round = engine == null ? 1 : engine.round();
        int pick = engine == null ? 1 : engine.pickInRound();
        int rounds = engine == null ? 3 : engine.rounds();
        return new ServerMessage.Draft(
                code,
                phase.json,
                host,
                options.format().json,
                options.bestOf(),
                sets.firstCode(),
                sets.names(),
                visibleSeed(to),
                list,
                round,
                pick,
                rounds,
                draftSettings.pickTimerSeconds(),
                List.copyOf(results),
                PodStandings.of(results, seats.size()),
                options.setMode(),
                sets.asProtocol(),
                sets.cube() == null ? null : sets.cube().asProtocol(),
                options.theme());
    }

    synchronized Phase phase() {
        return phase;
    }

    /**
     * True while a replay of this seed would show packs or pools that are still secret (phase 015). For sealed as
     * long as the pod exists (see visibleSeed): a replay with the same cube deals the same cards.
     */
    synchronized boolean keepsSeedSecret(long s) {
        return options.seed() == s && (phase != Phase.BUILDING || sealed != null);
    }

    /** For tests: the engine (null in the lobby). */
    synchronized DraftEngine engine() {
        return engine;
    }

    private void broadcast() {
        for (DraftSeat s : seats) {
            s.send(view(s));
        }
    }

    /** The seat's own pack and pool, to that seat only. */
    private void sendCards(DraftSeat s) {
        if ((engine == null && sealed == null) || !s.isHuman() || s.connection() == null) {
            return;
        }
        if (phase == Phase.DRAFTING) {
            Integer secondsLeft = null;
            if (pickTimer != null) {
                secondsLeft = (int) Math.max(0, (pickDeadlineMillis - System.currentTimeMillis() + 999) / 1000);
            }
            List<PaperCard> pack = engine.pack(s.index);
            s.send(new ServerMessage.DraftPack(
                    engine.step(),
                    engine.round(),
                    engine.pickInRound(),
                    DraftCards.of(pack, images, options.isCube()),
                    secondsLeft,
                    // Only from this seat's own pack and picks: nothing about other seats.
                    DraftTips.topPicks(pack, pool(s.index), options.isCube())));
        }
        s.send(new ServerMessage.DraftPool(DraftCards.of(pool(s.index), images, options.isCube())));
    }

    // ------------------------------------------------------------------ helpers

    private void resize(int seatCount) {
        while (seats.size() < seatCount) {
            seats.add(new DraftSeat(seats.size()));
        }
        while (seats.size() > seatCount) {
            seats.remove(seats.size() - 1);
        }
    }

    private DraftSeat seatAt(int index) {
        if (index < 0 || index >= seats.size()) {
            throw new RoomException("bad_seat", "No such seat.");
        }
        return seats.get(index);
    }

    private void requirePhase(Phase wanted, String message) {
        if (phase != wanted) {
            throw new RoomException("wrong_phase", message);
        }
    }

    private void requireHost(DraftSeat by) {
        if (by.index != host) {
            throw new RoomException("not_host", "Only the host can do this.");
        }
    }

    private String uniqueName(String requested) {
        return PlayerNames.unique(requested, this::nameTaken);
    }

    private boolean nameTaken(String name) {
        for (DraftSeat s : seats) {
            if (name.equalsIgnoreCase(s.name)) {
                return true;
            }
        }
        return false;
    }

    private void touch() {
        lastActivityMillis = System.currentTimeMillis();
    }
}
