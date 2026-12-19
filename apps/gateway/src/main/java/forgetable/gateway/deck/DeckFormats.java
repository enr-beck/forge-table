package forgetable.gateway.deck;

import forge.game.GameFormat;
import forge.model.FModel;
import java.util.ArrayList;
import java.util.List;

/**
 * The formats a deck can be checked against in the deck editor (phase 016): Forge's sanctioned
 * constructed formats (Standard, Pioneer, Modern, …), in Forge's order, then Commander (phase 039).
 * Requires ForgeBootstrap.init().
 */
public final class DeckFormats {

    /**
     * Forge's Commander rules (DeckFormat.Commander: deck size, singleton, colour identity, banned cards). Not one
     * of Forge's GameFormats, so DeckCheck checks it on its own; only decks with a Commander section are checked.
     */
    public static final String COMMANDER = "Commander";

    private DeckFormats() {}

    public static List<String> names() {
        List<String> names = new ArrayList<>();
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            names.add(f.getName());
        }
        names.add(COMMANDER);
        return names;
    }

    /** The constructed format with this name from {@link #names()}, or null (also for {@link #COMMANDER}). */
    public static GameFormat find(String name) {
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            if (f.getName().equals(name)) {
                return f;
            }
        }
        return null;
    }
}
