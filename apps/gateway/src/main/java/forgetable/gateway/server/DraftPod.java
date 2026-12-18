package forgetable.gateway.server;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import forge.card.CardEdition;
import forge.card.mana.ManaCostShard;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckSection;
import forge.deck.DeckgenUtil;
import forge.item.PaperCard;
import forge.model.FModel;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.draft.DraftEngine;
import forgetable.gateway.draft.DraftSeeds;
import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftSeatState;
import forgetable.gateway.protocol.ServerMessage;

/**
 * One booster draft for 2 to 8 seats, from lobby through picking to deck building and pairing.
 * The picking itself is DraftEngine (Forge's BoosterDraft in lockstep); this class handles people:
 * seats, connections, the host, the pick timer, who sees what, and starting matches.
 *
 * Hidden information: a seat's pack and pool are only ever sent to that seat; everyone else sees
 * counts (DraftSeatState). The pick log, which names every pick, is sent when the draft is over.
 *
 * Locking: every method that reads or changes the pod is "synchronized". Forge's draft calls are
 * fast (milliseconds), so they run under the lock too.
 */
final class DraftPod {

    enum Phase {
        LOBBY("lobby"), DRAFTING("drafting"), BUILDING("building");

        final String json;

        Phase(String json) {
            this.json = json;
        }
    }

    /** Basic lands in the order of SubmitDraftDeck.lands (WUBRG). */
    static final List<String> BASIC_LANDS = List.of("Plains", "Island", "Swamp", "Mountain", "Forest");
    /** Most copies of one basic land in a submitted deck; plenty for any limited deck. */
    static final int MAX_BASIC_LANDS = 40;

    final String code;
    private final GatewaySettings settings;
    private final DraftSettings draftSettings;
    private final ScheduledExecutorService timers;
    private final ImageRegistry images;
    private final RoomRegistry registry;
    private final List<DraftSeat> seats = new ArrayList<>();
    private int host;
    private CardEdition edition;
    private long seed;
    private Phase phase = Phase.LOBBY;
    private DraftEngine engine;
    private ScheduledFuture<?> pickTimer;
    private long pickDeadlineMillis;
    private boolean logSent;
    private long lastActivityMillis = System.currentTimeMillis();

    DraftPod(String code, CardEdition edition, long seed, int seatCount, GatewaySettings settings,
            DraftSettings draftSettings, ScheduledExecutorService timers, ImageRegistry images, RoomRegistry registry) {
        this.code = code;
        this.edition = edition;
        this.seed = seed;
        this.settings = settings;
        this.draftSettings = draftSettings;
        this.timers = timers;
        this.images = images;
        this.registry = registry;
        resize(seatCount);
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

    synchronized void configure(DraftSeat by, String setCode, String seedText, int seatCount) {
        requirePhase(Phase.LOBBY, "The draft has already started.");
        requireHost(by);
        CardEdition e = DraftSets.find(setCode);
        if (e == null) {
            throw new RoomException("bad_set", "Forge has no draftable set " + setCode + ".");
        }
        long s = parseSeed(seedText);
        if (seatCount < 2 || seatCount > 8) {
            throw new RoomException("bad_seats", "A draft has 2 to 8 seats.");
        }
        for (int i = seatCount; i < seats.size(); i++) {
            if (seats.get(i).isTaken()) {
                throw new RoomException("bad_seats", "Seat " + (i + 1) + " is taken.");
            }
        }
        edition = e;
        seed = s;
        resize(seatCount);
        touch();
        broadcast();
    }

    /** Free seats become AI drafters, Forge deals the packs, AI seats make their first picks. */
    synchronized void start(DraftSeat by) {
        requirePhase(Phase.LOBBY, "The draft has already started.");
        requireHost(by);
        List<DraftLogSeat> logSeats = new ArrayList<>();
        int ai = 0;
        for (DraftSeat s : seats) {
            if (!s.isTaken()) {
                s.kind = Seat.AI;
                s.name = "AI " + (++ai);
            }
            logSeats.add(new DraftLogSeat(s.index, s.kind, s.name));
        }
        engine = new DraftEngine(edition, seed, logSeats);
        phase = Phase.DRAFTING;
        touch();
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
        List<PaperCard> pool = engine.pool(seat.index);
        if (main == null || lands == null || lands.size() != BASIC_LANDS.size()) {
            throw new RoomException("bad_message", "main and five land counts are required.");
        }
        Deck deck = new Deck(seat.name);
        Set<Integer> used = addPoolCards(deck, pool, main);
        for (int i = 0; i < pool.size(); i++) {
            if (!used.contains(i)) {
                deck.getOrCreate(DeckSection.Sideboard).add(pool.get(i));
            }
        }
        for (int c = 0; c < BASIC_LANDS.size(); c++) {
            Integer n = lands.get(c);
            if (n == null || n < 0 || n > MAX_BASIC_LANDS) {
                throw new RoomException("bad_deck", "Between 0 and " + MAX_BASIC_LANDS + " of each basic land.");
            }
            if (n > 0) {
                deck.getMain().add(basicLand(BASIC_LANDS.get(c)), n);
            }
        }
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
        if (main == null) {
            throw new RoomException("bad_message", "main is required.");
        }
        Deck deck = new Deck(seat.name);
        addPoolCards(deck, engine.pool(seat.index), main);
        Map<ManaCostShard, Integer> lands = DeckgenUtil.suggestBasicLandCount(deck);
        return new ServerMessage.SuggestedLands(List.of( // same order as BASIC_LANDS
                lands.get(ManaCostShard.WHITE), lands.get(ManaCostShard.BLUE), lands.get(ManaCostShard.BLACK),
                lands.get(ManaCostShard.RED), lands.get(ManaCostShard.GREEN)));
    }

    /** Puts the pool cards with these indices into the main deck; returns the indices, each allowed once. */
    private static Set<Integer> addPoolCards(Deck deck, List<PaperCard> pool, List<Integer> main) {
        Set<Integer> used = new HashSet<>();
        for (Integer i : main) {
            if (i == null || i < 0 || i >= pool.size() || !used.add(i)) {
                throw new RoomException("bad_deck", "The deck names a card that is not in your pool.");
            }
            deck.getMain().add(pool.get(i));
        }
        return used;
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
            registry.startDraftMatch(seat.connection(), seat.name, seat.deck, null, other.name, other.deck);
            return;
        }
        if (other.left) {
            throw new RoomException("bad_seat", "This player has left the draft.");
        }
        seat.opponent = target;
        if (other.opponent != null && other.opponent == seat.index && other.deck != null
                && seat.connection() != null && other.connection() != null) {
            seat.opponent = null;
            other.opponent = null;
            broadcast();
            registry.startDraftMatch(seat.connection(), seat.name, seat.deck, other.connection(), other.name, other.deck);
            return;
        }
        broadcast();
    }

    private PaperCard basicLand(String name) {
        String set = engine.landSetCode();
        PaperCard card = set == null ? null : FModel.getMagicDb().getCommonCards().getCard(name, set);
        return card != null ? card : FModel.getMagicDb().getCommonCards().getCard(name);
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
        if (phase == Phase.BUILDING) {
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

    synchronized ServerMessage.Draft view() {
        List<DraftSeatState> list = new ArrayList<>();
        for (DraftSeat s : seats) {
            boolean connected = !s.isHuman() || s.connection() != null;
            int picks = engine == null ? 0 : engine.pool(s.index).size();
            boolean picking = phase == Phase.DRAFTING && !engine.hasPicked(s.index);
            boolean auto = engine != null && s.isHuman() && engine.isAuto(s.index);
            list.add(new DraftSeatState(s.index, s.kind, s.name, connected, auto, picks, picking, s.deck != null,
                    s.opponent));
        }
        int round = engine == null ? 1 : engine.round();
        int pick = engine == null ? 1 : engine.pickInRound();
        int rounds = engine == null ? 3 : engine.rounds();
        return new ServerMessage.Draft(code, phase.json, host, edition.getCode(), edition.getName(),
                DraftSeeds.format(seed), list, round, pick, rounds, draftSettings.pickTimerSeconds());
    }

    synchronized Phase phase() {
        return phase;
    }

    /** For tests: the engine (null in the lobby). */
    synchronized DraftEngine engine() {
        return engine;
    }

    private void broadcast() {
        ServerMessage.Draft view = view();
        for (DraftSeat s : seats) {
            s.send(view);
        }
    }

    /** The seat's own pack and pool, to that seat only. */
    private void sendCards(DraftSeat s) {
        if (engine == null || !s.isHuman() || s.connection() == null) {
            return;
        }
        if (phase == Phase.DRAFTING) {
            Integer secondsLeft = null;
            if (pickTimer != null) {
                secondsLeft = (int) Math.max(0, (pickDeadlineMillis - System.currentTimeMillis() + 999) / 1000);
            }
            s.send(new ServerMessage.DraftPack(engine.step(), engine.round(), engine.pickInRound(),
                    DraftCards.of(engine.pack(s.index), images), secondsLeft));
        }
        s.send(new ServerMessage.DraftPool(DraftCards.of(engine.pool(s.index), images)));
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

    static long parseSeed(String seedText) {
        if (seedText == null || seedText.isBlank()) {
            return DraftSeeds.random();
        }
        try {
            return DraftSeeds.parse(seedText);
        } catch (IllegalArgumentException e) {
            throw new RoomException("bad_seed", e.getMessage());
        }
    }

    private String uniqueName(String requested) {
        String base = Room.cleanName(requested);
        String name = base;
        int n = 2;
        while (nameTaken(name)) {
            name = base + " " + n++;
        }
        return name;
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
