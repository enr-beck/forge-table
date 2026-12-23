package forgetable.gateway.server;

import forgetable.gateway.Config;
import forgetable.gateway.deck.DeckLink;
import forgetable.gateway.protocol.ServerMessage;
import java.io.IOException;
import java.util.concurrent.Semaphore;
import java.util.function.Consumer;

/**
 * Loads decks from links (phase 075). A site may take many seconds, so each link gets a thread of its own and the
 * connection keeps answering; only a few at once (a Semaphore, see DraftReplays).
 */
final class DeckLinks {

    private static final int MAX_LINK_LENGTH = 500;

    private final Semaphore slots = new Semaphore(Config.maxDeckLinks());

    /** send gets a DeckFromLink message, in every case. */
    void start(String link, Consumer<ServerMessage> send) {
        if (!Config.deckLinksEnabled()) {
            send.accept(problem(link, "The host has switched off loading decks from links."));
            return;
        }
        if (link == null || link.isBlank() || link.length() > MAX_LINK_LENGTH) {
            send.accept(problem(link, "This is not a link to a deck."));
            return;
        }
        if (!slots.tryAcquire()) {
            send.accept(problem(link, "Other decks are being loaded. Try again in a moment."));
            return;
        }
        Thread t = new Thread(
                () -> {
                    try {
                        send.accept(load(link));
                    } finally {
                        slots.release();
                    }
                },
                "deck-link");
        t.setDaemon(true);
        t.start();
    }

    private static ServerMessage load(String link) {
        try {
            DeckLink.Loaded deck = DeckLink.load(link);
            return new ServerMessage.DeckFromLink(link, deck.name(), deck.text(), null);
        } catch (IOException | RuntimeException e) {
            String text = e.getMessage();
            return problem(link, text == null || text.isBlank() ? e.getClass().getSimpleName() : text);
        }
    }

    private static ServerMessage problem(String link, String text) {
        return new ServerMessage.DeckFromLink(link, null, null, text);
    }
}
