package forgetable.gateway.deck;

import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckSection;

/**
 * The game modes of a room (phase 039) and whether a deck fits one. The verdict on a Commander deck is Forge's
 * (DeckFormat.Commander); this class only keeps Commander decks out of constructed rooms and the other way round.
 */
public final class GameModes {

    public static final String CONSTRUCTED = "constructed";
    public static final String COMMANDER = "commander";

    private GameModes() {}

    /** True for "commander", false for "constructed" or null (rooms of older clients); anything else is refused. */
    public static boolean isCommander(String mode) {
        if (mode == null || CONSTRUCTED.equals(mode)) {
            return false;
        }
        if (COMMANDER.equals(mode)) {
            return true;
        }
        throw new IllegalArgumentException("mode must be \"constructed\" or \"commander\".");
    }

    /** Whether the deck has cards in its Commander section. */
    public static boolean hasCommander(Deck deck) {
        CardPool commander = deck.get(DeckSection.Commander);
        return commander != null && !commander.isEmpty();
    }

    /** Cards of the deck as a player sees them: main deck plus commander. */
    public static int cardCount(Deck deck) {
        CardPool commander = deck.get(DeckSection.Commander);
        return deck.getMain().countAll() + (commander == null ? 0 : commander.countAll());
    }

    /** Why the deck cannot be played in this mode, or null when it can. */
    public static String deckProblem(Deck deck, boolean commanderRoom) {
        if (!commanderRoom) {
            return hasCommander(deck) ? "A deck with a commander is played only in a Commander room." : null;
        }
        if (!hasCommander(deck)) {
            return "A Commander room needs a deck with a Commander section.";
        }
        String problem = DeckFormat.Commander.getDeckConformanceProblem(deck);
        return problem == null ? null : "The deck " + problem;
    }
}
