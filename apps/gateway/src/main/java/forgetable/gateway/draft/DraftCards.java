package forgetable.gateway.draft;

import java.util.ArrayList;
import java.util.List;

import forge.card.CardRules;
import forge.card.ColorSet;
import forge.item.PaperCard;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftCard;

/** PaperCard (a printing in a pack or pool) -> DraftCard for the browser. Only Forge's data, nothing derived. */
public final class DraftCards {

    private DraftCards() {
    }

    /** images null = card images switched off. */
    public static DraftCard of(PaperCard card, ImageRegistry images) {
        CardRules rules = card.getRules();
        boolean creature = rules.getType().isCreature();
        boolean planeswalker = rules.getType().isPlaneswalker();
        return new DraftCard(
                card.getName(),
                rules.getManaCost() == null || rules.getManaCost().isNoCost() ? null : rules.getManaCost().toString(),
                rules.getType().toString(),
                // Forge's card scripts write line breaks as the two characters backslash and n.
                rules.getOracleText() == null ? "" : rules.getOracleText().replace("\\n", "\n"),
                creature ? rules.getPower() : null,
                creature ? rules.getToughness() : null,
                planeswalker ? rules.getInitialLoyalty() : null,
                card.getRarity().toString(),
                colors(rules.getColor()),
                card.getEdition(),
                images == null ? null : images.idFor(card.getImageKey(false)));
    }

    public static List<DraftCard> of(List<PaperCard> cards, ImageRegistry images) {
        List<DraftCard> out = new ArrayList<>(cards.size());
        for (PaperCard c : cards) {
            out.add(of(c, images));
        }
        return out;
    }

    private static String colors(ColorSet c) {
        StringBuilder sb = new StringBuilder();
        if (c.hasWhite()) {
            sb.append('W');
        }
        if (c.hasBlue()) {
            sb.append('U');
        }
        if (c.hasBlack()) {
            sb.append('B');
        }
        if (c.hasRed()) {
            sb.append('R');
        }
        if (c.hasGreen()) {
            sb.append('G');
        }
        return sb.toString();
    }
}
