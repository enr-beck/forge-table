package forgetable.gateway.deck;

import forge.game.GameFormat;
import forge.model.FModel;
import java.util.ArrayList;
import java.util.List;

/**
 * The formats a deck can be checked against in the deck editor (phase 016): Forge's sanctioned
 * constructed formats (Standard, Pioneer, Modern, …), in Forge's order. Requires ForgeBootstrap.init().
 */
public final class DeckFormats {

    private DeckFormats() {}

    public static List<String> names() {
        List<String> names = new ArrayList<>();
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            names.add(f.getName());
        }
        return names;
    }

    /** The format with this name from {@link #names()}, or null. */
    public static GameFormat find(String name) {
        for (GameFormat f : FModel.getFormats().getSanctionedList()) {
            if (f.getName().equals(name)) {
                return f;
            }
        }
        return null;
    }
}
