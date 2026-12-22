package forgetable.gateway.deck;

import forge.StaticData;
import forge.item.PaperCard;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Looks up card names, e.g. those of a deck list, so the browser can show the deck's cards (phase 041). The printing
 * is the one Forge picks for the name when it loads a deck (CardDb.getCard), the same lookup DeckCheck uses to tell
 * known from unknown names. Requires ForgeBootstrap.init().
 */
public final class CardLookup {

    private CardLookup() {}

    /**
     * One entry per distinct name, in the order asked; card null = Forge does not know the name.
     *
     * @param images image ids for the cards; null = images switched off
     */
    public static List<ServerMessage.FoundCard> lookup(List<String> names, ImageRegistry images) {
        // A LinkedHashSet keeps the order of insertion and drops repeated names.
        Set<String> distinct = new LinkedHashSet<>();
        if (names != null) {
            for (String name : names) {
                if (name != null && !name.isBlank()) {
                    distinct.add(name.strip());
                }
            }
        }
        List<ServerMessage.FoundCard> out = new ArrayList<>(distinct.size());
        for (String name : distinct) {
            // The answer keeps the name as asked, so the client finds it; Forge looks it up as ForgeDecks.knownName
            // says.
            String known = ForgeDecks.knownName(name);
            PaperCard card = known == null
                    ? null
                    : StaticData.instance().getCommonCards().getCard(known);
            out.add(new ServerMessage.FoundCard(name, card == null ? null : DraftCards.of(card, images)));
        }
        return out;
    }
}
