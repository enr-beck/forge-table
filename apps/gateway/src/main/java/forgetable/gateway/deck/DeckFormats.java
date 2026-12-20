package forgetable.gateway.deck;

import forge.game.GameFormat;
import forge.game.GameType;
import forge.model.FModel;
import java.util.ArrayList;
import java.util.List;

/**
 * The formats a deck can be checked against in the deck editor (phase 016): Forge's sanctioned
 * constructed formats (Standard, Pioneer, Modern, …), in Forge's order, then Commander (phase 039) and Brawl
 * (phase 040).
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

    private DeckFormats() {}

    public static List<String> names() {
        List<String> names = new ArrayList<>();
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            names.add(f.getName());
        }
        names.add(COMMANDER);
        names.add(BRAWL);
        return names;
    }

    /** Forge's game type for {@link #COMMANDER} and {@link #BRAWL}, or null for every other name. */
    public static GameType commanderType(String name) {
        if (COMMANDER.equals(name)) {
            return GameType.Commander;
        }
        return BRAWL.equals(name) ? GameType.Brawl : null;
    }

    /** The constructed format with this name from {@link #names()}, or null (also for Commander and Brawl). */
    public static GameFormat find(String name) {
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            if (f.getName().equals(name)) {
                return f;
            }
        }
        return null;
    }
}
