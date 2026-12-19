package forgetable.gateway.forge;

import forge.card.ColorSet;
import forge.deck.Deck;
import forge.deck.DeckProxy;
import forge.game.GameType;
import forge.game.card.CardView;
import forge.game.card.CardView.CardStateView;

/** Colours as Forge reports them, written as letters in WUBRG order ("" = colourless). For display only. */
public final class CardColors {

    private CardColors() {
    }

    public static String letters(ColorSet c) {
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

    /** Colours of a whole deck, as Forge's deck lists show them (main deck; hybrid costs only if the lands fit). */
    public static String ofDeck(Deck deck) {
        return letters(new DeckProxy(deck, "", GameType.Constructed, null).getColor());
    }

    /**
     * What a card shows about its owner's deck, as Forge's colour mask (one bit per colour): its colours, for a
     * land the mana it makes. 0 for tokens, copies and face-down cards, which need not look like a card of the deck.
     */
    static int shownBy(CardView c) {
        if (c.isToken() || c.isCloned() || c.isFaceDown()) {
            return 0;
        }
        CardStateView s = c.getCurrentState();
        boolean land = s.getType() != null && s.getType().isLand();
        ColorSet colors = land ? s.origProduceMana() : s.getOriginalColors();
        return colors == null ? 0 : colors.getColor();
    }
}
