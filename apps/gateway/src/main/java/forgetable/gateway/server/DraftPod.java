package forgetable.gateway.server;

import forge.card.CardEdition;
import forge.card.mana.ManaCostShard;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckSection;
import forge.deck.DeckgenUtil;
import forge.game.GameType;
import forge.item.PaperCard;
import forge.model.FModel;
import forgetable.gateway.draft.Cube;
import forgetable.gateway.draft.DeckSuggestion;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.draft.DraftEngine;
import forgetable.gateway.draft.DraftSeeds;
import forgetable.gateway.draft.DraftSetList;
import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.draft.DraftThemes;
import forgetable.gateway.draft.DraftTips;
import forgetable.gateway.draft.ForgeCubes;
import forgetable.gateway.draft.SealedPools;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.CubeChoice;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftSeatState;
import forgetable.gateway.protocol.MatchResult;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.protocol.Standing;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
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

    /** draft = booster draft, sealed = six boosters per seat, no picking (phase 012). */
    enum Format {
        DRAFT("draft"),
        SEALED("sealed");

        final String json;

        Format(String json) {
            this.json = json;
        }

        /** null = draft. */
        static Format parse(String json) {
            if (json == null) {
                return DRAFT;
            }
            for (Format f : values()) {
                if (f.json.equals(json)) {
                    return f;
                }
            }
            throw new RoomException("bad_format", "The format is \"draft\" or \"sealed\".");
        }
    }

    /** Games per match between the pod's players unless the host chooses otherwise. */
    static final int DEFAULT_BEST_OF = 3;

    /** Basic lands in the order of SubmitDraftDeck.lands (WUBRG). */
    static final List<String> BASIC_LANDS = List.of("Plains", "Island", "Swamp", "Mountain", "Forest");
    /** Most copies of one basic land in a submitted deck; plenty for any limited deck. */
    static final int MAX_BASIC_LANDS = 40;
    /**
     * Copies of each basic land put into the sideboard of a submitted deck (phase 012), so the lands can
     * change with the cards between the games of a match – as Forge's own sealed mode adds basic lands
     * to the pool.
     */
    static final int SIDEBOARD_BASIC_LANDS = 10;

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
    private Format format;
    private int bestOf;
    /** Sealed pools (null in the lobby and for drafts). */
    private SealedPools sealed;

    private DraftSetList sets;
    /** How the sets were chosen: DraftSetList.ONE, PER_ROUND or RANDOM (phase 052). */
    private String setMode;
    /** The theme random sets are drawn from (DraftThemes), null = all sets or another set mode. */
    private String theme;

    private long seed;
    /** The host typed the seed; false = random, then nobody is told it before the end of the draft. */
    private boolean seedTyped;

    private Phase phase = Phase.LOBBY;
    private DraftEngine engine;
    private ScheduledFuture<?> pickTimer;
    private long pickDeadlineMillis;
    private boolean logSent;
    private long lastActivityMillis = System.currentTimeMillis();

    DraftPod(
            String code,
            Format format,
            int bestOf,
            String setMode,
            DraftSetList sets,
            long seed,
            boolean seedTyped,
            int seatCount,
            GatewaySettings settings,
            DraftSettings draftSettings,
            ScheduledExecutorService timers,
            ImageRegistry images,
            RoomRegistry registry) {
        this.code = code;
        this.format = format;
        this.bestOf = bestOf;
        this.setMode = setMode;
        this.sets = sets;
        this.seed = seed;
        this.seedTyped = seedTyped;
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

    synchronized void configure(
            DraftSeat by,
            String formatJson,
            int games,
            String setCode,
            String seedText,
            boolean keepSeed,
            int seatCount,
            String mode,
            List<String> setCodes,
            CubeChoice cube,
            String themeId) {
        requirePhase(Phase.LOBBY, "The draft has already started.");
        requireHost(by);
        Format f = Format.parse(formatJson);
        int b = checkBestOf(games);
        String m = parseSetMode(mode);
        long s = keepSeed ? seed : parseSeed(seedText);
        String th = DraftSetList.RANDOM.equals(m) ? checkTheme(themeId) : null;
        DraftSetList chosen = DraftSetList.CUBE.equals(m)
                ? DraftSetList.of(chooseCube(cube))
                : chooseSets(m, setCode, setCodes, s, th);
        if (seatCount < 2 || seatCount > 8) {
            throw new RoomException("bad_seats", "A draft has 2 to 8 seats.");
        }
        for (int i = seatCount; i < seats.size(); i++) {
            if (seats.get(i).isTaken()) {
                throw new RoomException("bad_seats", "Seat " + (i + 1) + " is taken.");
            }
        }
        format = f;
        bestOf = b;
        setMode = m;
        theme = th;
        sets = chosen;
        seed = s;
        seedTyped = keepSeed ? seedTyped : isTyped(seedText);
        resize(seatCount);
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
        requireEnoughCards();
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
        if (format == Format.SEALED) {
            sealed = new SealedPools(sets, seed, seats.size());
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
        engine = new DraftEngine(sets, seed, logSeats);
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
        List<PaperCard> pool = pool(seat.index);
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
            deck.getOrCreate(DeckSection.Sideboard).add(basicLand(BASIC_LANDS.get(c)), SIDEBOARD_BASIC_LANDS);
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
        addPoolCards(deck, pool(seat.index), main);
        Map<ManaCostShard, Integer> lands = DeckgenUtil.suggestBasicLandCount(deck);
        return new ServerMessage.SuggestedLands(List.of( // same order as BASIC_LANDS
                lands.get(ManaCostShard.WHITE),
                lands.get(ManaCostShard.BLUE),
                lands.get(ManaCostShard.BLACK),
                lands.get(ManaCostShard.RED),
                lands.get(ManaCostShard.GREEN)));
    }

    /** The deck Forge's AI would build from the seat's own pool (phase 061); asking again gives the same deck. */
    synchronized ServerMessage.SuggestedDeck suggestDeck(DraftSeat seat) {
        requirePhase(Phase.BUILDING, "Decks are built after the draft.");
        touch();
        DeckSuggestion s;
        try {
            s = DeckSuggestion.of(
                    pool(seat.index),
                    landSetCode(),
                    DraftSeeds.derive(seed, "suggest-deck", seat.index),
                    BASIC_LANDS,
                    sets.cube() != null);
        } catch (RuntimeException e) { // Forge gives up on pools it finds no two colours in
            System.err.println("Forge could not suggest a deck: " + e);
            throw new RoomException("no_suggestion", "Forge could not build a deck from this pool.");
        }
        return new ServerMessage.SuggestedDeck(s.main(), s.lands());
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
            registry.startDraftMatch(
                    seat.connection(),
                    seat.name,
                    seat.deck,
                    null,
                    other.name,
                    other.deck,
                    gameType(),
                    bestOf,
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
                    gameType(),
                    bestOf,
                    resultListener(seat.index, other.index));
            return;
        }
        broadcast();
    }

    /** Forge's limited game type for the pod's matches: sideboarding between games, 40-card decks. */
    private GameType gameType() {
        return format == Format.SEALED ? GameType.Sealed : GameType.Draft;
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

    /**
     * Standings from the results: matches and games won and lost per seat, best first (match wins,
     * then fewer match losses, then games won minus games lost, then seat). Counting only.
     */
    private List<Standing> standings() {
        int n = seats.size();
        int[] matchWins = new int[n];
        int[] matchLosses = new int[n];
        int[] gameWins = new int[n];
        int[] gameLosses = new int[n];
        for (MatchResult r : results) {
            gameWins[r.seatA()] += r.winsA();
            gameLosses[r.seatA()] += r.winsB();
            gameWins[r.seatB()] += r.winsB();
            gameLosses[r.seatB()] += r.winsA();
            if (r.winner() != null) {
                int loser = r.winner() == r.seatA() ? r.seatB() : r.seatA();
                matchWins[r.winner()]++;
                matchLosses[loser]++;
            }
        }
        List<Standing> rows = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            rows.add(new Standing(i, matchWins[i], matchLosses[i], gameWins[i], gameLosses[i]));
        }
        rows.sort(Comparator.comparingInt((Standing r) -> -r.matchWins())
                .thenComparingInt(Standing::matchLosses)
                .thenComparingInt(r -> -(r.gameWins() - r.gameLosses()))
                .thenComparingInt(Standing::seat));
        return rows;
    }

    /** The seat's cards: its picks (draft) or its opened boosters (sealed). */
    private List<PaperCard> pool(int seat) {
        if (sealed != null) {
            return sealed.pool(seat);
        }
        return engine == null ? List.of() : engine.pool(seat);
    }

    private String landSetCode() {
        return sealed != null ? sealed.landSetCode() : engine.landSetCode();
    }

    private PaperCard basicLand(String name) {
        String set = landSetCode();
        PaperCard card =
                set == null ? null : FModel.getMagicDb().getCommonCards().getCard(name, set);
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
            if (phase == Phase.LOBBY && seedTyped) {
                // The host who leaves knows this seed and could look up the packs; the next host must not learn it.
                seed = DraftSeeds.random();
                seedTyped = false;
                if (DraftSetList.RANDOM.equals(setMode)) {
                    sets = DraftSetList.random(seed, theme); // drawn from the seed
                }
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
        boolean visible =
                phase == Phase.LOBBY ? seedTyped && to.index == host : phase == Phase.BUILDING && sealed == null;
        return visible ? DraftSeeds.format(seed) : null;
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
        int round = engine == null ? 1 : engine.round();
        int pick = engine == null ? 1 : engine.pickInRound();
        int rounds = engine == null ? 3 : engine.rounds();
        return new ServerMessage.Draft(
                code,
                phase.json,
                host,
                format.json,
                bestOf,
                sets.firstCode(),
                sets.names(),
                visibleSeed(to),
                list,
                round,
                pick,
                rounds,
                draftSettings.pickTimerSeconds(),
                List.copyOf(results),
                standings(),
                setMode,
                sets.asProtocol(),
                sets.cube() == null ? null : sets.cube().asProtocol(),
                theme);
    }

    synchronized Phase phase() {
        return phase;
    }

    /**
     * True while a replay of this seed would show packs or pools that are still secret (phase 015). For sealed as
     * long as the pod exists (see visibleSeed): a replay with the same cube deals the same cards.
     */
    synchronized boolean keepsSeedSecret(long s) {
        return seed == s && (phase != Phase.BUILDING || sealed != null);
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
                    DraftCards.of(pack, images, sets.cube() != null),
                    secondsLeft,
                    // Only from this seat's own pack and picks: nothing about other seats.
                    DraftTips.topPicks(pack, pool(s.index), sets.cube() != null)));
        }
        s.send(new ServerMessage.DraftPool(DraftCards.of(pool(s.index), images, sets.cube() != null)));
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

    static int checkBestOf(int games) {
        if (games != 1 && games != 3) {
            throw new RoomException("bad_best_of", "A match has 1 or 3 games.");
        }
        return games;
    }

    /** null = DraftSetList.ONE. */
    static String parseSetMode(String mode) {
        if (mode == null || DraftSetList.ONE.equals(mode)) {
            return DraftSetList.ONE;
        }
        if (DraftSetList.PER_ROUND.equals(mode) || DraftSetList.RANDOM.equals(mode) || DraftSetList.CUBE.equals(mode)) {
            return mode;
        }
        throw new RoomException("bad_set", "Unknown set choice " + mode + ".");
    }

    /** null = all sets. */
    private static String checkTheme(String id) {
        if (id != null && !DraftThemes.exists(id)) {
            throw new RoomException("bad_set", "Forge has no draft theme " + id + ".");
        }
        return id;
    }

    /** The cube the host chose; null = the one already chosen (e.g. only the number of seats changes). */
    private Cube chooseCube(CubeChoice choice) {
        if (choice == null) {
            if (sets.cube() == null) {
                throw new RoomException("bad_cube", "Choose a cube.");
            }
            return sets.cube();
        }
        if (choice.id() != null) {
            Cube cube = ForgeCubes.find(choice.id());
            if (cube == null) {
                throw new RoomException("bad_cube", "Forge has no cube " + choice.id() + ".");
            }
            return cube;
        }
        try {
            return Cube.fromText(choice.name(), choice.text(), draftSettings.maxCubeCards());
        } catch (Cube.CubeException e) {
            throw new RoomException("bad_cube", e.getMessage());
        }
    }

    /** Every card is dealt only as often as it is in the cube, so a small cube is enough for fewer seats only. */
    private void requireEnoughCards() {
        if (sets.cube() == null) {
            return;
        }
        int enoughFor = sets.cube().seatsFor(format == Format.SEALED ? SealedPools.BOOSTERS : DraftSetList.ROUNDS);
        if (seats.size() > enoughFor) {
            throw new RoomException(
                    "cube_too_small",
                    "The cube has " + sets.cube().size() + " cards, enough for " + enoughFor + " seats, not "
                            + seats.size() + ".");
        }
    }

    /** The sets for a set mode (from parseSetMode): setCode for "one", setCodes for "perRound", drawn from seed and theme for "random". */
    static DraftSetList chooseSets(String mode, String setCode, List<String> setCodes, long seed, String theme) {
        if (DraftSetList.CUBE.equals(mode)) { // a new draft starts with a set, the host chooses the cube in the lobby
            throw new RoomException("bad_set", "Choose the cube in the lobby.");
        }
        if (DraftSetList.RANDOM.equals(mode)) {
            return DraftSetList.random(seed, theme);
        }
        if (DraftSetList.PER_ROUND.equals(mode)) {
            if (setCodes == null || setCodes.size() != DraftSetList.ROUNDS) {
                throw new RoomException(
                        "bad_set", "Choose one set for each of the " + DraftSetList.ROUNDS + " pack rounds.");
            }
            List<CardEdition> editions = new ArrayList<>();
            for (String code : setCodes) {
                editions.add(findSet(code));
            }
            return DraftSetList.perRound(editions);
        }
        return DraftSetList.of(findSet(setCode));
    }

    private static CardEdition findSet(String code) {
        CardEdition e = DraftSets.find(code);
        if (e == null) {
            throw new RoomException("bad_set", "Forge has no draftable set " + code + ".");
        }
        return e;
    }

    /** false = the gateway draws a random seed. */
    static boolean isTyped(String seedText) {
        return seedText != null && !seedText.isBlank();
    }

    static long parseSeed(String seedText) {
        if (!isTyped(seedText)) {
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
