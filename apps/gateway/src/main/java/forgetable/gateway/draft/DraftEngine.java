package forgetable.gateway.draft;

import forge.card.CardEdition;
import forge.deck.Deck;
import forge.gamemodes.limited.DraftPack;
import forge.gamemodes.limited.LimitedPlayer;
import forge.gamemodes.limited.LimitedPlayerAI;
import forge.item.PaperCard;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftPick;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Supplier;

/**
 * Drives one Forge booster draft in lockstep: in every step each seat picks one card from the pack in
 * front of it; only when all seats have picked are the packs passed (Forge's BoosterDraft.passPacks).
 * AI seats pick at once (Forge's LimitedPlayerAI), human seats when {@link #pick} is called.
 *
 * No draft rules here: packs, passing direction, AI choices and the pool are Forge's. This class only
 * decides when to call Forge, checks that a pick names a card of the seat's current pack, and writes
 * the pick log.
 *
 * Reproducible: the packs come from seeds derived from the draft seed (see ForgeDraft), every AI pick
 * runs with its own derived seed, and the result of a step does not depend on the order in which the
 * humans picked. Same seed + same human picks = same draft; {@link #replay} relies on that.
 *
 * Not thread-safe: the owner (DraftPod) calls it while holding its lock.
 */
public final class DraftEngine {

    /**
     * Told at the start of every step, before any seat picks: the pack in front of each seat (empty if
     * it has none). Used by the replay (phase 015) to show the packs; the lists are copies.
     */
    public interface StepListener {
        void stepStarted(int step, int round, int pickInRound, List<List<PaperCard>> packs);
    }

    /** Why a pick was refused; code goes to the client as the error code. */
    public static final class PickException extends RuntimeException {
        private final String code;

        PickException(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }

    private final DraftSetList sets;
    private final long seed;
    private final List<DraftLogSeat> seats;
    private final ForgeDraft draft;
    private final List<LimitedPlayer> players;
    private final boolean[] human;
    /** Human seats whose picks the AI makes for now (seat handed to the AI). */
    private final boolean[] auto;

    private final StandInDrafter[] standIns;
    /** Each seat's picks in order (Forge's own pool is a set of counts and forgets the order). */
    private final List<List<PaperCard>> pools = new ArrayList<>();

    private final boolean[] done;
    private final List<DraftPick> log = new ArrayList<>();
    private final List<DraftPick> stepPicks = new ArrayList<>();
    private final Map<Integer, Deck> aiDecks = new HashMap<>();
    private int step;
    private int pickInRound;
    private boolean finished;
    /** null = nobody listens. */
    private final StepListener listener;

    /**
     * Deals the packs and lets the AI seats make their first picks.
     *
     * @param seats one entry per seat, in seat order; kind "human" or "ai"
     */
    public DraftEngine(CardEdition edition, long seed, List<DraftLogSeat> seats) {
        this(DraftSetList.of(edition), seed, seats, null);
    }

    /** As above with one set per pack round (phase 052). */
    public DraftEngine(DraftSetList sets, long seed, List<DraftLogSeat> seats) {
        this(sets, seed, seats, null);
    }

    private DraftEngine(DraftSetList sets, long seed, List<DraftLogSeat> seats, StepListener listener) {
        this.listener = listener;
        this.sets = sets;
        this.seed = seed;
        this.seats = List.copyOf(seats);
        int n = seats.size();
        Set<Integer> humans = new TreeSet<>();
        human = new boolean[n];
        auto = new boolean[n];
        done = new boolean[n];
        standIns = new StandInDrafter[n];
        for (int i = 0; i < n; i++) {
            human[i] = "human".equals(seats.get(i).kind());
            if (human[i]) {
                humans.add(i);
            }
            pools.add(new ArrayList<>());
        }
        draft = new ForgeDraft(sets, n, humans, seed);
        players = draft.getAllPlayers();
        for (int i = 0; i < n; i++) {
            if (human[i]) {
                standIns[i] = new StandInDrafter(i, draft);
            }
        }
        beginStep();
        advance();
    }

    /** Builds a draft from a pick log and replays its human picks. The result has the same packs, picks and pools. */
    public static DraftEngine replay(CardEdition edition, DraftLog log) {
        return replay(DraftSetList.of(edition), log, null);
    }

    /** As {@link #replay(CardEdition, DraftLog)} with the log's sets (see DraftSetList.fromLog). */
    public static DraftEngine replay(DraftSetList sets, DraftLog log) {
        return replay(sets, log, null);
    }

    /** As {@link #replay(DraftSetList, DraftLog)}, telling listener about every step (null = nobody). */
    public static DraftEngine replay(DraftSetList sets, DraftLog log, StepListener listener) {
        DraftEngine engine = new DraftEngine(sets, DraftSeeds.parse(log.seed()), log.seats(), listener);
        for (DraftPick p : log.picks()) {
            if (engine.human[p.seat()]) {
                engine.apply(p.seat(), p.step(), p.index(), p.auto());
                engine.advance();
            }
        }
        return engine;
    }

    // ------------------------------------------------------------------ picks

    /** A human's pick: index into the seat's current pack, step as the client saw it (stale clicks are refused). */
    public void pick(int seat, int step, int index) {
        if (!human[seat]) {
            throw new PickException("bad_pick", "This seat is not picked by a person.");
        }
        apply(seat, step, index, false);
        advance();
    }

    /** Lets Forge's AI pick for a human seat that has not picked in this step (pick timer ran out). */
    public void autoPick(int seat) {
        standInPick(seat);
        advance();
    }

    private void standInPick(int seat) {
        while (!finished && human[seat] && !done[seat]) {
            DraftPack pack = currentPack(seat);
            if (pack == null) {
                done[seat] = true;
                return;
            }
            PaperCard card = seeded(
                    DraftSeeds.derive(
                            seed, "auto-pick", seat, step, pools.get(seat).size()),
                    () -> standIns[seat].choose(pools.get(seat), pack));
            apply(seat, step, pack.indexOf(card), true);
        }
    }

    /** Hands a human seat to the AI (true) or back to its person (false). Picks for it at once if it is waiting. */
    public void setAuto(int seat, boolean on) {
        if (!human[seat]) {
            return;
        }
        auto[seat] = on;
        if (on) {
            autoPick(seat);
        }
    }

    /** Forge's AI with a seed of its own and the rankings that fit the packs. */
    private <T> T seeded(long callSeed, Supplier<T> work) {
        return PickRankings.with(sets.cube() != null, () -> SeededRandom.with(callSeed, work));
    }

    private void apply(int seat, int step, int index, boolean byAi) {
        if (finished) {
            throw new PickException("draft_over", "The draft is over.");
        }
        if (step != this.step) {
            throw new PickException("stale_pick", "This pack has already moved on.");
        }
        if (done[seat]) {
            throw new PickException("already_picked", "You have already picked from this pack.");
        }
        DraftPack pack = currentPack(seat);
        if (pack == null || index < 0 || index >= pack.size()) {
            throw new PickException("bad_pick", "There is no such card in your pack.");
        }
        PaperCard card = pack.get(index);
        Boolean passed = players.get(seat).draftCard(card);
        pools.get(seat).add(card);
        stepPicks.add(new DraftPick(step, seat, index, card.getName(), byAi));
        // Forge answers false when a card lets the player pick again from the same pack.
        if (passed == null || passed) {
            done[seat] = true;
        }
    }

    // ------------------------------------------------------------------ steps

    private void beginStep() {
        step++;
        pickInRound++;
        for (int i = 0; i < done.length; i++) {
            done[i] = currentPack(i) == null;
        }
        if (listener != null) {
            List<List<PaperCard>> packs = new ArrayList<>();
            for (int i = 0; i < done.length; i++) {
                DraftPack pack = currentPack(i);
                packs.add(pack == null ? List.of() : List.copyOf(pack));
            }
            listener.stepStarted(step, draft.getRound(), pickInRound, packs);
        }
        for (int i = 0; i < done.length; i++) {
            if (!human[i]) {
                aiPicks(i);
            } else if (auto[i]) {
                standInPick(i);
            }
        }
    }

    /** An AI seat picks until Forge passes its pack. Each pick has its own seed. */
    private void aiPicks(int seat) {
        LimitedPlayer player = players.get(seat);
        int extra = 0;
        while (!done[seat]) {
            DraftPack pack = currentPack(seat);
            if (pack == null) {
                done[seat] = true;
                break;
            }
            PaperCard card = seeded(DraftSeeds.derive(seed, "ai-pick", seat, step, extra++), player::chooseCard);
            if (card == null) {
                done[seat] = true;
                break;
            }
            int index = pack.indexOf(card);
            Boolean passed = player.draftCard(card);
            pools.get(seat).add(card);
            stepPicks.add(new DraftPick(step, seat, index, card.getName(), false));
            if (passed == null || passed) {
                done[seat] = true;
            }
        }
    }

    /** While every seat has picked: log the step, pass the packs (Forge), open the next round or finish. */
    private void advance() {
        while (!finished && allDone()) {
            stepPicks.sort(Comparator.comparingInt(DraftPick::seat)); // stable: a seat's extra picks keep their order
            log.addAll(stepPicks);
            stepPicks.clear();
            draft.passPacks();
            if (draft.isRoundOver()) {
                if (!draft.startRound()) {
                    finished = true;
                    return;
                }
                pickInRound = 0;
            }
            beginStep();
        }
    }

    private boolean allDone() {
        for (boolean d : done) {
            if (!d) {
                return false;
            }
        }
        return true;
    }

    // ------------------------------------------------------------------ views

    /** The seat's current pack, or null if it has none (waiting for the others, or draft over). */
    private DraftPack currentPack(int seat) {
        if (finished) {
            return null;
        }
        DraftPack pack = players.get(seat).nextChoice();
        return pack == null || pack.isEmpty() ? null : pack;
    }

    /** Cards the seat may pick from now; empty if it has picked in this step or the draft is over. */
    public List<PaperCard> pack(int seat) {
        DraftPack pack = done[seat] ? null : currentPack(seat);
        return pack == null ? List.of() : List.copyOf(pack);
    }

    public boolean hasPicked(int seat) {
        return finished || done[seat];
    }

    public List<PaperCard> pool(int seat) {
        return Collections.unmodifiableList(pools.get(seat));
    }

    public int step() {
        return step;
    }

    /** 1-based pack number. */
    public int round() {
        return draft.getRound();
    }

    /** 1-based pick number within the current pack round. */
    public int pickInRound() {
        return pickInRound;
    }

    public int rounds() {
        return draft.getNumRounds();
    }

    public boolean isFinished() {
        return finished;
    }

    public boolean isAuto(int seat) {
        return auto[seat];
    }

    public long seed() {
        return seed;
    }

    public DraftSetList sets() {
        return sets;
    }

    public List<DraftPick> picks() {
        return Collections.unmodifiableList(log);
    }

    public DraftLog log() {
        return new DraftLog(
                DraftLog.FORMAT,
                sets.firstCode(),
                DraftSeeds.format(seed),
                seats,
                List.copyOf(log),
                sets.single() ? null : sets.codes(),
                sets.cube() == null ? null : sets.cube().forLog(seed, DraftSetList.ROUNDS * seats.size()));
    }

    /** Forge's AI deck for an AI seat (after the draft), built with a seed of its own so it is the same every time. */
    public Deck aiDeck(int seat) {
        if (human[seat] || !finished) {
            throw new IllegalStateException("Seat " + seat + " has no AI deck");
        }
        return aiDecks.computeIfAbsent(
                seat,
                s -> seeded(
                        DraftSeeds.derive(seed, "ai-deck", s),
                        () -> ((LimitedPlayerAI) players.get(s)).buildDeck(landSetCode())));
    }

    /** The set whose basic lands decks of this draft use, or null if it has none (Forge then picks one). */
    public String landSetCode() {
        return sets.landSetCode();
    }
}
