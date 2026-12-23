package forgetable.gateway.draft;

import forge.card.CardEdition;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftSet;
import java.util.ArrayList;
import java.util.List;

/**
 * The set of every pack round of a draft or sealed event (phase 052): the same set three times (the
 * usual case), one set per round chosen by the host, or three sets drawn at random from the draft seed.
 * A sealed event opens two boosters of each round's set. Or no set at all but a cube, dealt over all rounds.
 *
 * Only the choice of sets lives here; the boosters themselves are Forge's (SealedTemplate per set).
 */
public final class DraftSetList {

    /** Pack rounds of a draft, as in Forge's booster draft for a block. */
    public static final int ROUNDS = 3;

    /** How the sets were chosen; the JSON values of the protocol's DraftSetMode. */
    public static final String ONE = "one";

    public static final String PER_ROUND = "perRound";
    public static final String RANDOM = "random";
    public static final String CUBE = "cube";

    /** Empty for a cube. */
    private final List<CardEdition> rounds;

    /** null = boosters of the sets in rounds. */
    private final Cube cube;

    private DraftSetList(List<CardEdition> rounds) {
        if (rounds.size() != ROUNDS) {
            throw new IllegalArgumentException("A draft has " + ROUNDS + " pack rounds, not " + rounds.size());
        }
        this.rounds = List.copyOf(rounds);
        this.cube = null;
    }

    private DraftSetList(Cube cube) {
        this.rounds = List.of();
        this.cube = cube;
    }

    public static DraftSetList of(Cube cube) {
        return new DraftSetList(cube);
    }

    /** The same set in every round. */
    public static DraftSetList of(CardEdition edition) {
        return new DraftSetList(List.of(edition, edition, edition));
    }

    /** One set per round, in round order (repeats allowed). */
    public static DraftSetList perRound(List<CardEdition> editions) {
        return new DraftSetList(editions);
    }

    /**
     * Three different sets drawn from a theme of {@link DraftThemes} (null = from all sets) with seeds derived from the draft seed, so
     * the same seed draws the same sets (as long as Forge offers the same sets).
     */
    public static DraftSetList random(long seed, String theme) {
        List<DraftSet> pool = new ArrayList<>(DraftThemes.sets(theme));
        List<CardEdition> picked = new ArrayList<>();
        for (int round = 0; round < ROUNDS; round++) {
            if (pool.isEmpty()) {
                pool = new ArrayList<>(DraftThemes.sets(theme)); // fewer sets than rounds: repeats allowed
            }
            int index = Math.floorMod(DraftSeeds.derive(seed, "set", round), pool.size());
            picked.add(DraftSets.find(pool.remove(index).code()));
        }
        return new DraftSetList(picked);
    }

    /** The sets a pick log was drafted with, or null if Forge no longer offers one of them (or a card of the cube). */
    public static DraftSetList fromLog(DraftLog log) {
        if (log.cube() != null) {
            Cube cube = Cube.fromLog(log.cube());
            return cube == null ? null : new DraftSetList(cube);
        }
        List<String> codes =
                log.setCodes() == null ? List.of(log.setCode(), log.setCode(), log.setCode()) : log.setCodes();
        if (codes.size() != ROUNDS) {
            return null;
        }
        List<CardEdition> editions = new ArrayList<>();
        for (String code : codes) {
            CardEdition e = DraftSets.find(code);
            if (e == null) {
                return null;
            }
            editions.add(e);
        }
        return new DraftSetList(editions);
    }

    /** null = the packs come from the sets. */
    public Cube cube() {
        return cube;
    }

    /** The set of round 0, 1 or 2; not for a cube. */
    public CardEdition round(int round) {
        return rounds.get(round);
    }

    /** Edition code of the first round, "" for a cube. */
    public String firstCode() {
        return cube != null ? "" : rounds.get(0).getCode();
    }

    /** Name of the first round's set, or of the cube. */
    public String firstName() {
        return cube != null ? cube.name() : rounds.get(0).getName();
    }

    /** True if every round uses the same set (or the cube). */
    public boolean single() {
        return rounds.stream().allMatch(e -> e.getCode().equals(rounds.get(0).getCode()));
    }

    /** Edition codes in round order; empty for a cube. */
    public List<String> codes() {
        return rounds.stream().map(CardEdition::getCode).toList();
    }

    /** For the protocol: one entry per round; empty for a cube. */
    public List<DraftSet> asProtocol() {
        return rounds.stream().map(e -> new DraftSet(e.getCode(), e.getName())).toList();
    }

    /** "Name", or "Name / Name / Name" when the rounds differ. */
    public String names() {
        return single()
                ? firstName()
                : String.join(" / ", rounds.stream().map(CardEdition::getName).toList());
    }

    /**
     * The set whose basic lands decks of this event use: the first round's set that has basic lands, or null
     * if none has or it is a cube (Forge then picks one).
     */
    public String landSetCode() {
        for (CardEdition e : rounds) {
            if (e.hasBasicLands()) {
                return e.getCode();
            }
        }
        return null;
    }
}
