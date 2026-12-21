package forgetable.gateway.forge;

import forge.StaticData;
import forge.deck.Deck;
import forge.game.GameFormat;
import forge.game.card.CardFaceView;
import forge.item.PaperCard;
import forgetable.gateway.deck.DeckFormats;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Format filter for Forge's long card-name lists ("choose a land card name", "name a card"). A room has no format,
 * so each player gets the narrowest of the nested formats in which their own deck is legal (never the opponent's,
 * which would give away something about that deck), and the client offers "only cards from Standard". Which names
 * belong to the format is Forge's own filter (GameFormat.getFilterRules), so it also drops the rebalanced Alchemy
 * versions ("A-Base Camp"). Every name stays allowed: it is a filter for the eye only.
 */
public final class ChoiceFormat {

    /** Forge's constructed formats from the narrowest to the widest, each one's cards inside the next one's. */
    static final List<String> NESTED = List.of("Standard", "Pioneer", "Modern", "Legacy", "Vintage");

    private ChoiceFormat() {}

    /** The first format of {@link #NESTED} in which Forge finds no card of the deck illegal, or null. */
    public static GameFormat narrowestFor(Deck deck) {
        if (deck == null) {
            return null;
        }
        for (String name : NESTED) {
            GameFormat format = DeckFormats.find(name);
            if (format != null && format.getDeckConformanceProblem(deck) == null) {
                return format;
            }
        }
        return null;
    }

    /** Whether every option is a card name (Forge's chooseSingleCardFace hands the GUI CardFaceViews). */
    static boolean areCardNames(List<Object> choices) {
        if (choices.isEmpty()) {
            return false;
        }
        for (Object o : choices) {
            if (!(o instanceof CardFaceView)) {
                return false;
            }
        }
        return true;
    }

    /**
     * The same names once each, in Forge's order. Forge lists some names twice (e.g. "Academy Ruins") and reads
     * only the name from the answer (PlayerControllerHuman.chooseSingleCardFace), so dropping a repeat changes
     * nothing about what can be chosen.
     */
    static List<Object> withoutRepeats(List<Object> choices) {
        List<Object> once = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Object o : choices) {
            if (seen.add(((CardFaceView) o).getName())) {
                once.add(o);
            }
        }
        return once;
    }

    /** Indices of the names Forge counts as part of the format (card names only, see areCardNames). */
    static List<Integer> inFormat(GameFormat format, List<Object> choices) {
        List<Integer> in = new ArrayList<>();
        for (int i = 0; i < choices.size(); i++) {
            PaperCard card =
                    StaticData.instance().getCommonCards().getUniqueByName(((CardFaceView) choices.get(i)).getName());
            if (card != null && format.getFilterRules().test(card)) {
                in.add(i);
            }
        }
        return in;
    }
}
