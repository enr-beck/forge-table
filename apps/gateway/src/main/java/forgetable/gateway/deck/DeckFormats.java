package forgetable.gateway.deck;

import forge.game.GameFormat;
import forge.game.GameType;
import forge.model.FModel;
import java.util.ArrayList;
import java.util.List;

/**
 * The formats a deck can be checked against in the deck editor (phase 016): Forge's sanctioned
 * constructed formats (Standard, Pioneer, Modern, …), in Forge's order, then the formats with a commander: Commander
 * (phase 039), Brawl (phase 040), Oathbreaker and Tiny Leaders (phase 043).
 * Requires ForgeBootstrap.init().
 */
public final class DeckFormats {

    /**
     * Forge's Commander rules (DeckFormat.Commander: deck size, singleton, colour identity, banned cards). Not one
     * of Forge's GameFormats, so DeckCheck checks it on its own; only decks with a Commander section are checked.
     */
    public static final String COMMANDER = "Commander";

    /**
     * Forge's Brawl rules (DeckFormat.Brawl plus the card pool of Forge's "Brawl" format, see GameModes). Like
     * Commander, checked only for decks with a Commander section.
     */
    public static final String BRAWL = "Brawl";

    /** Forge's Oathbreaker rules (DeckFormat.Oathbreaker plus Forge's "Oathbreaker" card pool, see GameModes). */
    public static final String OATHBREAKER = "Oathbreaker";

    /** Forge's Tiny Leaders rules (DeckFormat.TinyLeaders: 50 cards, mana value 3 or less, its banned list). */
    public static final String TINY_LEADERS = "Tiny Leaders";

    /** The formats with a commander, in the order of GameModes.COMMANDER_TYPES. */
    public static final List<String> WITH_COMMANDER = List.of(COMMANDER, BRAWL, OATHBREAKER, TINY_LEADERS);

    private DeckFormats() {}

    public static List<String> names() {
        List<String> names = new ArrayList<>();
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            names.add(f.getName());
        }
        names.addAll(WITH_COMMANDER);
        return names;
    }

    /** Forge's game type for a name in {@link #WITH_COMMANDER}, or null for every other name. */
    public static GameType commanderType(String name) {
        int i = name == null ? -1 : WITH_COMMANDER.indexOf(name);
        return i < 0 ? null : GameModes.COMMANDER_TYPES.get(i);
    }

    /** The format name of a game type from GameModes.COMMANDER_TYPES ("Tiny Leaders"), else the type's name. */
    public static String nameOf(GameType type) {
        int i = GameModes.COMMANDER_TYPES.indexOf(type);
        return i < 0 ? type.name() : WITH_COMMANDER.get(i);
    }

    /** The constructed format with this name from {@link #names()}, or null (also for the formats with a commander). */
    public static GameFormat find(String name) {
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            if (f.getName().equals(name)) {
                return f;
            }
        }
        return null;
    }
}
