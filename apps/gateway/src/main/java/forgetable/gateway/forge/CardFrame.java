package forgetable.gateway.forge;

import forge.card.ColorSet;
import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.card.CardView.CardStateView;
import forge.gui.card.CardDetailUtil;
import forge.gui.card.CardDetailUtil.DetailColors;
import forge.item.PaperCard;
import java.util.List;

/**
 * The colours of a card's frame, written as letters for the web client. The colours are Forge's own
 * (CardDetailUtil.getBorderColors: L for a colourless land, C for another colourless card, M for four or five
 * colours); as on a printed card of today, a multicoloured card is gold (M) unless its mana cost is hybrid, then its
 * frame is split into its two or three colours (e.g. "RW"). A colourless land shows the colours of the mana it makes
 * (Forge's origProduceMana), like a printed land: one colour, two split, three or more gold. For display only: Forge
 * decides the colours, we only translate.
 */
public final class CardFrame {

    private CardFrame() {}

    /**
     * The frame of a printing outside a game (draft packs, card search), the same way as for a card at the table: Forge
     * makes a card of the printing that belongs to no game. Card.fromPaperCard and not Forge's getCardForUi, whose
     * cache is a plain HashMap that several sessions would fill at once.
     */
    public static String of(PaperCard printing) {
        CardView view = Card.fromPaperCard(printing, null).getView();
        return view.isSplitCard()
                ? split(view.getLeftSplitState(), view.getRightSplitState())
                : colors(view.getCurrentState());
    }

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

    /**
     * A split card: each half has its own frame, so the card's frame is split into the halves' colours (Fire // Ice:
     * "RU"); gold when a half is gold or together more than three colours.
     */
    static String split(CardStateView left, CardStateView right) {
        String both = colors(left) + colors(right);
        StringBuilder sb = new StringBuilder();
        for (char ch : both.toCharArray()) {
            if (sb.indexOf(String.valueOf(ch)) < 0) {
                sb.append(ch);
            }
        }
        String letters = sb.toString();
        if (letters.contains("M") || letters.length() > 3) {
            return "M";
        }
        // A colourless half (C or L) beside a coloured one adds nothing to the frame.
        String coloured = letters.replaceAll("[CL]", "");
        return coloured.isEmpty() ? letters.substring(0, 1) : coloured;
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
