package forgetable.gateway.deck;

import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.game.GameFormat;
import forge.game.GameType;
import forge.model.FModel;

/**
 * The game modes of a room (phase 039: Constructed, Commander; phase 040: Brawl) and whether a deck fits one. The
 * verdict on a Commander or Brawl deck is Forge's; this class only keeps decks with a commander out of constructed
 * rooms and the other way round. Requires ForgeBootstrap.init() for the Brawl check.
 */
public final class GameModes {

    public static final String CONSTRUCTED = "constructed";
    public static final String COMMANDER = "commander";
    public static final String BRAWL = "brawl";

    private GameModes() {}

    /**
     * Forge's game type for a room mode: "constructed" (or null, rooms of older clients), "commander" or "brawl";
     * anything else is refused.
     */
    public static GameType gameType(String mode) {
        if (mode == null || CONSTRUCTED.equals(mode)) {
            return GameType.Constructed;
        }
        if (COMMANDER.equals(mode)) {
            return GameType.Commander;
        }
        if (BRAWL.equals(mode)) {
            return GameType.Brawl;
        }
        throw new IllegalArgumentException("mode must be \"constructed\", \"commander\" or \"brawl\".");
    }

    /** The room mode of a game type from {@link #gameType(String)}, as the protocol names it. */
    public static String modeOf(GameType type) {
        return switch (type) {
            case Commander -> COMMANDER;
            case Brawl -> BRAWL;
            default -> CONSTRUCTED;
        };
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

    /** Why the deck cannot be played in a room of this game type, or null when it can. */
    public static String deckProblem(Deck deck, GameType type) {
        if (type != GameType.Commander && type != GameType.Brawl) {
            return hasCommander(deck) ? "A deck with a commander is played only in a Commander or Brawl room." : null;
        }
        if (!hasCommander(deck)) {
            return "A " + type.name() + " room needs a deck with a Commander section.";
        }
        String problem = commanderFormatProblem(deck, type);
        return problem == null ? null : "The deck " + problem;
    }

    /**
     * Forge's check of a deck with a commander for Commander or Brawl, as the end of a sentence ("should have at
     * least 99 cards"), or null when the deck passes. DeckFormat checks deck size, singleton, colour identity and the
     * commander; for Brawl it does not check the card pool, so Forge's own "Brawl" GameFormat (sets and banned cards,
     * the list Forge's Brawl deck editor offers) checks that too.
     */
    static String commanderFormatProblem(Deck deck, GameType type) {
        String problem = type.getDeckFormat().getDeckConformanceProblem(deck);
        if (problem != null || type != GameType.Brawl) {
            return problem;
        }
        return brawlCardPool().getDeckConformanceProblem(deck);
    }

    /** Forge's card pool for Brawl (FModel's "Brawl" format, the one DeckFormat.Brawl's card filter is made from). */
    static GameFormat brawlCardPool() {
        return FModel.getFormats().get("Brawl");
    }
}
