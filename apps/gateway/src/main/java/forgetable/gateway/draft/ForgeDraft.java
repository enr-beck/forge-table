package forgetable.gateway.draft;

import forge.card.CardEdition;
import forge.gamemodes.limited.BoosterDraft;
import forge.gamemodes.limited.LimitedPoolType;
import forge.item.PaperCard;
import forge.item.SealedTemplate;
import forge.item.generation.IUnOpenedProduct;
import forge.item.generation.UnOpenedProduct;
import forge.model.FModel;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

/**
 * Forge's BoosterDraft for one set per pack round (phase 052: the rounds may differ), without any dialog: Forge's own factory methods ask the user for
 * the set through the GUI. "extends" makes this a subclass, so it may use BoosterDraft's protected
 * constructor and its product list. Everything else (packs, passing, AI drafters) is Forge's.
 */
final class ForgeDraft extends BoosterDraft {

    static final int ROUNDS = DraftSetList.ROUNDS;

    ForgeDraft(DraftSetList sets, int seats, Set<Integer> humanSeats, long seed) {
        super(LimitedPoolType.Block, seats);
        if (sets.cube() != null) {
            Iterator<List<PaperCard>> packs =
                    sets.cube().deal(seed, ROUNDS * seats).iterator();
            for (int round = 0; round < ROUNDS; round++) {
                product.add(() -> new ArrayList<>(
                        packs.next())); // Forge takes cards out of a pack; the rounds share the cube's packs: Forge
                // opens
                // them round by round
            }
        } else {
            for (int round = 0; round < ROUNDS; round++) {
                product.add(new SeededPack(booster(sets.round(round)), seed, round));
            }
            setDoublePick(sets.round(0).getDraftOptions().getDoublePick());
        }
        setHumanSeats(humanSeats);
        // Opens round 1: every seat gets its first pack. Forge calls our SeededPack once per seat and round.
        initializeBoosters();
    }

    static SealedTemplate booster(CardEdition edition) {
        SealedTemplate booster = FModel.getMagicDb().getBoosters().get(edition.getCode());
        if (booster == null) {
            throw new IllegalArgumentException("Forge has no booster for " + edition.getCode());
        }
        return booster;
    }

    /**
     * One round's boosters. Forge calls get() once per seat, in seat order; each pack is generated with
     * its own seed derived from (draft seed, round, seat), so no pack depends on another.
     */
    private static final class SeededPack implements IUnOpenedProduct {
        private final SealedTemplate booster;
        private final long seed;
        private final int round;
        private int seat;

        SeededPack(SealedTemplate booster, long seed, int round) {
            this.booster = booster;
            this.seed = seed;
            this.round = round;
        }

        @Override
        public List<PaperCard> get() {
            long packSeed = DraftSeeds.derive(seed, "pack", round, seat++);
            return SeededRandom.with(packSeed, () -> new UnOpenedProduct(booster).get());
        }
    }
}
