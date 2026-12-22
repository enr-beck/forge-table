package forgetable.gateway.draft;

import forge.card.CardRules;
import forge.gamemodes.limited.CardRanker;
import forge.item.PaperCard;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.forge.CardFrame;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftCard;
import java.util.ArrayList;
import java.util.List;

/** PaperCard (a printing in a pack or pool) -> DraftCard for the browser. Only Forge's data, nothing derived. */
public final class DraftCards {

    private DraftCards() {}

    /** A card outside a cube. images null = card images switched off. */
    public static DraftCard of(PaperCard card, ImageRegistry images) {
        return of(card, images, false);
    }

    /** cube = rated by Forge's ranking for cubes instead of its set's. */
    public static DraftCard of(PaperCard card, ImageRegistry images, boolean cube) {
        CardRules rules = card.getRules();
        boolean creature = rules.getType().isCreature();
        boolean planeswalker = rules.getType().isPlaneswalker();
        return new DraftCard(
                card.getName(),
                rules.getManaCost() == null || rules.getManaCost().isNoCost()
                        ? null
                        : rules.getManaCost().toString(),
                rules.getType().toString(),
                // Forge's card scripts write line breaks as the two characters backslash and n.
                rules.getOracleText() == null ? "" : rules.getOracleText().replace("\\n", "\n"),
                creature ? rules.getPower() : null,
                creature ? rules.getToughness() : null,
                planeswalker ? rules.getInitialLoyalty() : null,
                card.getRarity().toString(),
                CardColors.letters(rules.getColor()),
                card.getEdition(),
                images == null ? null : images.idFor(card.getImageKey(false)),
                rating(card, cube),
                CardFrame.of(card),
                rules.getManaCost() == null ? 0 : rules.getManaCost().getCMC());
    }

    /**
     * Forge's pick score for the card in its set, the number its draft AI picks by (CardRanker.getRawScore:
     * 100 = first in the set's pick list, 0 = last), rounded to a whole number. Forge returns a negative
     * score (its SCORE_UNPICKABLE, -100) for basic lands and for cards its rankings do not list: null then.
     * The raw score ignores earlier picks and colours, so it stays the same for the whole draft.
     */
    static Integer rating(PaperCard card, boolean cube) {
        double score = PickRankings.with(cube, () -> CardRanker.getRawScore(card));
        return score < 0 ? null : (int) Math.round(score);
    }

    public static List<DraftCard> of(List<PaperCard> cards, ImageRegistry images) {
        return of(cards, images, false);
    }

    public static List<DraftCard> of(List<PaperCard> cards, ImageRegistry images, boolean cube) {
        List<DraftCard> out = new ArrayList<>(cards.size());
        for (PaperCard c : cards) {
            out.add(of(c, images, cube));
        }
        return out;
    }
}
