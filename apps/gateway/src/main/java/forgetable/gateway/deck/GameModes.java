package forgetable.gateway.deck;

import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckSection;
import forge.game.GameFormat;
import forge.game.GameType;
import forge.model.FModel;
import java.util.List;

/**
 * The game modes of a room (phase 039: Constructed, Commander; phase 040: Brawl; phase 043: Oathbreaker, Tiny Leaders)
 * and whether a deck fits one. The verdict on a deck with a commander is Forge's; this class only keeps decks with a
 * commander out of constructed rooms and the other way round. Requires ForgeBootstrap.init() for the card pool checks.
 */
public final class GameModes {

    public static final String CONSTRUCTED = "constructed";
    public static final String COMMANDER = "commander";
    public static final String BRAWL = "brawl";
    public static final String OATHBREAKER = "oathbreaker";
    public static final String TINY_LEADERS = "tinyLeaders";

    /** Forge's game types whose decks have a commander, in the order the start page shows them. */
    public static final List<GameType> COMMANDER_TYPES =
            List.of(GameType.Commander, GameType.Brawl, GameType.Oathbreaker, GameType.TinyLeaders);

    private GameModes() {}

    /**
     * Forge's game type for a room mode: "constructed" (or null, rooms of older clients), "commander", "brawl",
     * "oathbreaker" or "tinyLeaders"; anything else is refused.
     */
    public static GameType gameType(String mode) {
        if (mode == null || CONSTRUCTED.equals(mode)) {
            return GameType.Constructed;
        }
        return switch (mode) {
            case COMMANDER -> GameType.Commander;
            case BRAWL -> GameType.Brawl;
            case OATHBREAKER -> GameType.Oathbreaker;
            case TINY_LEADERS -> GameType.TinyLeaders;
            default ->
                throw new IllegalArgumentException(
                        "mode must be \"constructed\", \"commander\", \"brawl\", \"oathbreaker\" or \"tinyLeaders\".");
        };
    }

    /** The room mode of a game type from {@link #gameType(String)}, as the protocol names it. */
    public static String modeOf(GameType type) {
        return switch (type) {
            case Commander -> COMMANDER;
            case Brawl -> BRAWL;
            case Oathbreaker -> OATHBREAKER;
            case TinyLeaders -> TINY_LEADERS;
            default -> CONSTRUCTED;
        };
    }

    /** Whether decks of this game type have a commander (Commander, Brawl, Oathbreaker, Tiny Leaders). */
    public static boolean isCommanderType(GameType type) {
        return COMMANDER_TYPES.contains(type);
    }

    /**
     * Whether a room of this game type may have more than two seats (phase 050, decided by the owner): Commander, Brawl
     * and Oathbreaker. Constructed and Tiny Leaders stay duels. Forge itself sets the starting life per player count.
     */
    public static boolean allowsMultiplayer(GameType type) {
        return type == GameType.Commander || type == GameType.Brawl || type == GameType.Oathbreaker;
    }

    /**
     * Whether the deck has cards in its Commander section. In Oathbreaker that section holds the oathbreaker and the
     * signature spell, as in Forge's own decks.
     */
    public static boolean hasCommander(Deck deck) {
        CardPool commander = deck.get(DeckSection.Commander);
        return commander != null && !commander.isEmpty();
    }

    /** Cards of the deck as a player sees them: main deck plus commander (and signature spell). */
    public static int cardCount(Deck deck) {
        CardPool commander = deck.get(DeckSection.Commander);
        return deck.getMain().countAll() + (commander == null ? 0 : commander.countAll());
    }

    /** Why the deck cannot be played in a room of this game type, or null when it can. */
    public static String deckProblem(Deck deck, GameType type) {
        if (!isCommanderType(type)) {
            return hasCommander(deck)
                    ? "A deck with a commander is played only in Commander, Brawl, Oathbreaker or Tiny Leaders."
                    : constructedSizeProblem(deck, type);
        }
        if (!hasCommander(deck)) {
            return "A " + DeckFormats.nameOf(type) + " room needs a deck with a Commander section.";
        }
        String problem = commanderFormatProblem(deck, type);
        return problem == null ? null : "The deck " + problem;
    }

    /**
     * Too few cards for a Constructed room (phase 047): the minimum of Forge's Constructed deck format (60). Only the
     * size: Forge's full check would also refuse more than four copies, which the gateway's test decks and casual
     * decks ("30 Mountain, 30 Raging Goblin") use on purpose. Other game types (sealed, draft) are not checked here.
     */
    static String constructedSizeProblem(Deck deck, GameType type) {
        if (type != GameType.Constructed) {
            return null;
        }
        int min = DeckFormat.Constructed.getMainRange().getMinimum();
        int size = deck.getMain().countAll();
        return size < min ? "A Constructed deck needs at least " + min + " cards; this one has " + size + "." : null;
    }

    /**
     * Forge's check of a deck with a commander for one of {@link #COMMANDER_TYPES}, as the end of a sentence ("should
     * have at least 99 cards"), or null when the deck passes. DeckFormat checks deck size, singleton, colour identity,
     * the commander (in Oathbreaker also the signature spell) and, for Commander and Tiny Leaders, the card pool. For
     * Brawl and Oathbreaker DeckFormat does not check the card pool, so Forge's own "Brawl" or "Oathbreaker" GameFormat
     * (sets and banned cards, the list Forge's deck editor offers for it) checks that too.
     */
    static String commanderFormatProblem(Deck deck, GameType type) {
        String problem = type.getDeckFormat().getDeckConformanceProblem(deck);
        if (problem != null) {
            return problem;
        }
        GameFormat pool = cardPool(type);
        return pool == null ? null : pool.getDeckConformanceProblem(deck);
    }

    /**
     * Forge's card pool for Brawl or Oathbreaker (FModel's "Brawl" and "Oathbreaker" formats, the ones DeckFormat's
     * card filters are made from), null for the other types.
     */
    static GameFormat cardPool(GameType type) {
        return switch (type) {
            case Brawl -> FModel.getFormats().get("Brawl");
            case Oathbreaker -> FModel.getFormats().get("Oathbreaker");
            default -> null;
        };
    }
}
