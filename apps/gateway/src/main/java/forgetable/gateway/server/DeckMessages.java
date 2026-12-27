package forgetable.gateway.server;

import forgetable.gateway.Config;
import forgetable.gateway.deck.CardLookup;
import forgetable.gateway.deck.CardSearch;
import forgetable.gateway.deck.CommanderSuggestions;
import forgetable.gateway.deck.DeckCheck;
import forgetable.gateway.deck.DeckFormats;
import forgetable.gateway.deck.PreconDecks;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.List;

/**
 * Messages of the deck editor: card search, deck check (phase 016), card lookup (phase 041) and Forge's precons
 * (phase 033). They need no room or draft.
 */
final class DeckMessages {

    private final Session session;
    private final RoomRegistry registry;

    DeckMessages(Session session, RoomRegistry registry) {
        this.session = session;
        this.registry = registry;
    }

    /** False = not one of these messages. */
    boolean handle(ClientMessage message) {
        if (message instanceof ClientMessage.SearchCards m) {
            if (m.suggestFor() == null) {
                searchCards(m);
            } else {
                // May ask a website, which can take seconds: on a thread of its own, so this connection keeps
                // answering.
                registry.suggestionThread().execute(() -> {
                    try {
                        searchCards(m);
                    } catch (RoomException e) {
                        session.sendError(e);
                    }
                });
            }
        } else if (message instanceof ClientMessage.GetDeckFormats) {
            session.send(new ServerMessage.DeckFormats(DeckFormats.names()));
        } else if (message instanceof ClientMessage.CheckDeck m) {
            session.send(DeckCheck.check(m.checkId(), m.deck(), m.format()));
        } else if (message instanceof ClientMessage.CheckDeckFormats m) {
            List<ServerMessage.LegalFormats> results = new ArrayList<>();
            for (ClientMessage.DeckToCheck d : m.decks() == null ? List.<ClientMessage.DeckToCheck>of() : m.decks()) {
                DeckCheck.Legality legality = DeckCheck.legality(d.deck());
                results.add(new ServerMessage.LegalFormats(
                        d.id(),
                        legality.formats(),
                        legality.colors(),
                        legality.unknownCards(),
                        legality.problems(),
                        legality.formatProblems(),
                        legality.analysis(),
                        legality.bracket()));
            }
            session.send(new ServerMessage.DeckLegality(results));
        } else if (message instanceof ClientMessage.GetPrecons) {
            session.send(new ServerMessage.Precons(PreconDecks.infos()));
        } else if (message instanceof ClientMessage.LookupCards m) {
            session.send(new ServerMessage.CardLookup(CardLookup.lookup(m.names(), registry.images())));
        } else if (message instanceof ClientMessage.LoadDeckLink m) {
            registry.deckLinks().start(m.link(), session::send);
        } else if (message instanceof ClientMessage.GetPreconDeck m) {
            session.send(new ServerMessage.PreconDeck(m.id(), m.id() == null ? null : PreconDecks.text(m.id())));
        } else {
            return false;
        }
        return true;
    }

    private void searchCards(ClientMessage.SearchCards m) {
        CardSearch.Result result;
        ClientMessage.SuggestFor deck = m.suggestFor();
        CommanderSuggestions.Suggestions suggestions = deck == null
                ? null
                : CommanderSuggestions.forDeck(
                        deck.commanders() == null ? List.of() : deck.commanders(),
                        deck.inDeck() == null ? List.of() : deck.inDeck(),
                        m.format());
        int cap = Config.cardSearchLimit();
        int limit = m.limit() <= 0 ? cap : Math.min(m.limit(), cap);
        int offset = Math.max(0, m.offset());
        try {
            result = CardSearch.search(
                    m.query(), m.colors(), m.format(), suggestions, offset, limit, registry.images(), m.germanNames());
        } catch (IllegalArgumentException e) {
            throw new RoomException("unknown_format", e.getMessage());
        }
        ServerMessage.Suggested suggested = suggestions == null
                ? null
                : new ServerMessage.Suggested(
                        suggestions.commanders(), suggestions.withoutData(), suggestions.sources());
        session.send(new ServerMessage.CardSearch(
                m.searchId(), offset, result.cards(), result.more(), result.total(), suggested));
    }
}
