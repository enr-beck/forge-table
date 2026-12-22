package forgetable.gateway.draft;

import forge.card.CardEdition;
import forge.deck.Deck;
import forge.gamemodes.limited.SealedDeckBuilder;
import forge.item.PaperCard;
import forge.item.SealedTemplate;
import forge.item.generation.UnOpenedProduct;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The card pools of one sealed event (phase 012): every seat opens {@link #BOOSTERS} boosters
 * of one set, or (phase 052) two of each round's set, or six packs of a cube.
 *
 * Forge's own SealedCardPoolGenerator asks for pool type, set and booster count through dialogs, so it
 * cannot run on a server. This class does what its block mode does for a single set: Forge's boosters
 * (UnOpenedProduct of the set's SealedTemplate), six per seat. AI seats build their deck with Forge's
 * SealedDeckBuilder, as Forge's sealed mode does for its AI opponents.
 *
 * Reproducible: each booster is opened with its own seed derived from the event seed, seat and booster
 * number, so a pool depends only on set, seed and seat (not on the number of seats or on other pools).
 */
public final class SealedPools {

    /** Boosters per player, as in Forge's sealed mode for a normal set (CardBlock.getCntBoostersSealed). */
    public static final int BOOSTERS = 6;

    private final DraftSetList sets;
    private final long seed;
    private final List<List<PaperCard>> pools = new ArrayList<>();
    private final Map<Integer, Deck> aiDecks = new HashMap<>();

    public SealedPools(CardEdition edition, long seed, int seats) {
        this(DraftSetList.of(edition), seed, seats);
    }

    /** Booster n of a seat comes from the set of round n * 3 / 6: two boosters of each round's set. */
    public SealedPools(DraftSetList sets, long seed, int seats) {
        this.sets = sets;
        this.seed = seed;
        if (sets.cube() != null) {
            List<List<PaperCard>> packs = sets.cube().deal(seed, seats * BOOSTERS);
            for (int seat = 0; seat < seats; seat++) {
                List<PaperCard> pool = new ArrayList<>();
                packs.subList(seat * BOOSTERS, (seat + 1) * BOOSTERS).forEach(pool::addAll);
                pools.add(Collections.unmodifiableList(pool));
            }
            return;
        }
        List<SealedTemplate> boosters = new ArrayList<>();
        for (int n = 0; n < BOOSTERS; n++) {
            boosters.add(ForgeDraft.booster(sets.round(n * DraftSetList.ROUNDS / BOOSTERS)));
        }
        for (int seat = 0; seat < seats; seat++) {
            List<PaperCard> pool = new ArrayList<>();
            for (int n = 0; n < BOOSTERS; n++) {
                long packSeed = DraftSeeds.derive(seed, "sealed-pack", seat, n);
                SealedTemplate booster = boosters.get(n);
                pool.addAll(SeededRandom.with(packSeed, () -> new UnOpenedProduct(booster).get()));
            }
            pools.add(Collections.unmodifiableList(pool));
        }
    }

    /** The seat's cards in the order the boosters were opened. */
    public List<PaperCard> pool(int seat) {
        return pools.get(seat);
    }

    /** Forge's deck for an AI seat, built with a seed of its own so it is the same every time. */
    public Deck aiDeck(int seat) {
        return aiDecks.computeIfAbsent(
                seat,
                s -> PickRankings.with(
                        sets.cube() != null,
                        () -> SeededRandom.with(
                                DraftSeeds.derive(seed, "sealed-ai-deck", s),
                                () -> new SealedDeckBuilder(new ArrayList<>(pools.get(s))).buildDeck(landSetCode()))));
    }

    /** The set whose basic lands decks of this event use, or null if it has none (Forge then picks one). */
    public String landSetCode() {
        return sets.landSetCode();
    }
}
