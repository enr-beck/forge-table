package forgetable.gateway.forge;

import forge.card.ColorSet;
import forge.game.card.CardView.CardStateView;
import forge.gui.card.CardDetailUtil;
import forge.gui.card.CardDetailUtil.DetailColors;
import java.util.List;

/**
 * The colours of a card's frame, written as letters for the web client. The colours are Forge's own
 * (CardDetailUtil.getBorderColors: L for a colourless land, C for another colourless card, M for four or five
 * colours); as on a printed card of today, a multicoloured card is gold (M) unless its mana cost is hybrid, then its
 * frame is split into its two or three colours (e.g. "RW"). A colourless land shows the colours of the mana it makes
 * (Forge's origProduceMana), like a printed land: one colour, two split, three or more gold. For display only: Forge
 * decides the colours, we only translate.
 */
final class CardFrame {

    private CardFrame() {}

    static String colors(CardStateView face) {
        // canShow = true: ViewProjector only calls this for a card the player may see.
        List<DetailColors> colors = CardDetailUtil.getBorderColors(face, true);
        if (colors.equals(List.of(DetailColors.LAND))) {
            ColorSet made = face.origProduceMana();
            if (made == null || made.isColorless()) {
                return "L";
            }
            return made.countColors() > 2 ? "M" : letters(CardDetailUtil.getBorderColors(made));
        }
        boolean hybrid = face.getManaCost() != null && face.getManaCost().hasHybrid();
        if (colors.size() > 1 && !hybrid) {
            return "M";
        }
        return letters(colors);
    }

    private static String letters(List<DetailColors> colors) {
        StringBuilder sb = new StringBuilder();
        for (DetailColors color : colors) {
            sb.append(letter(color));
        }
        return sb.toString();
    }

    private static String letter(DetailColors color) {
        // A switch expression: each case gives the value, no "break" needed.
        return switch (color) {
            case WHITE -> "W";
            case BLUE -> "U";
            case BLACK -> "B";
            case RED -> "R";
            case GREEN -> "G";
            case MULTICOLOR -> "M";
            case LAND -> "L";
            default -> "C"; // colourless, and Forge's fallbacks (face down without colours, unknown)
        };
    }
}
