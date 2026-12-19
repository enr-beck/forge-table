package forgetable.gateway.draft;

import forge.card.CardEdition;
import forge.deck.Deck;
import forge.gamemodes.limited.SealedDeckBuilder;
import forge.item.PaperCard;
import forge.item.SealedTemplate;
import forge.item.generation.UnOpenedProduct;
import forge.model.FModel;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The card pools of one sealed event (phase 012): every seat opens {@link #BOOSTERS} boosters of one set.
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

    private final CardEdition edition;
    private final long seed;
    private final List<List<PaperCard>> pools = new ArrayList<>();
    private final Map<Integer, Deck> aiDecks = new HashMap<>();

    public SealedPools(CardEdition edition, long seed, int seats) {
        this.edition = edition;
        this.seed = seed;
        SealedTemplate booster = FModel.getMagicDb().getBoosters().get(edition.getCode());
        if (booster == null) {
            throw new IllegalArgumentException("Forge has no booster for " + edition.getCode());
        }
        for (int seat = 0; seat < seats; seat++) {
            List<PaperCard> pool = new ArrayList<>();
            for (int n = 0; n < BOOSTERS; n++) {
                long packSeed = DraftSeeds.derive(seed, "sealed-pack", seat, n);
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
                s -> SeededRandom.with(
                        DraftSeeds.derive(seed, "sealed-ai-deck", s),
                        () -> new SealedDeckBuilder(new ArrayList<>(pools.get(s))).buildDeck(landSetCode())));
    }

    /** The set whose basic lands decks of this event use, or null if it has none (Forge then picks one). */
    public String landSetCode() {
        return edition.hasBasicLands() ? edition.getCode() : null;
    }
}
