package forgetable.gateway.deck;

import forge.deck.RemoteDecks;
import java.io.IOException;
import java.util.List;
import java.util.regex.Pattern;

/** A deck behind a link (phase 075), as a text list in DeckText's format. Requires ForgeBootstrap.init(). */
public final class DeckLink {

    /** name = the deck's name on its page. */
    public record Loaded(String name, String text) {}

    /** The printing Forge's readers add to a card, " [M11] 149"; our lists carry names only. */
    private static final Pattern PRINTING = Pattern.compile("\\s+\\[[A-Za-z0-9_]{2,7}\\](?:\\s+\\S+)?\\s*$");

    private DeckLink() {}

    public static Loaded load(String link) throws IOException {
        RemoteDecks.Page page = RemoteDecks.load(link.strip());
        return new Loaded(page.name(), toList(page.text()));
    }

    /**
     * Forge's import text as main deck, sideboard and commander. A name Forge does not know stays in the list, so the
     * player sees which card is missing.
     */
    static String toList(String importText) throws IOException {
        StringBuilder plain = new StringBuilder();
        for (String line : importText.split("\\R")) {
            plain.append(PRINTING.matcher(line).replaceFirst("")).append('\n');
        }
        DeckText.Parsed deck;
        try {
            deck = DeckText.parse(plain.toString());
        } catch (IllegalArgumentException e) {
            throw new IOException(e.getMessage(), e);
        }
        if (deck.main().isEmpty() && deck.commander().isEmpty()) {
            throw new IOException("There are no cards in this deck.");
        }
        StringBuilder out = new StringBuilder();
        append(out, null, deck.main());
        append(out, "Sideboard", deck.sideboard());
        append(out, "Commander", deck.commander());
        return out.toString();
    }

    private static void append(StringBuilder out, String heading, List<DeckText.Entry> cards) {
        if (cards.isEmpty()) {
            return;
        }
        if (heading != null) {
            out.append(out.isEmpty() ? "" : "\n").append(heading).append('\n');
        }
        for (DeckText.Entry card : cards) {
            out.append(card.count()).append(' ').append(forgeName(card.name())).append('\n');
        }
    }

    /** Deck pages name both faces of a double-faced card ("Front // Back"), Forge only the front one. */
    private static String forgeName(String name) {
        String known = ForgeDecks.knownName(name);
        if (known != null) {
            return known;
        }
        int faces = name.indexOf(" // ");
        String front = faces < 0 ? null : ForgeDecks.knownName(name.substring(0, faces));
        return front == null ? name : front;
    }
}
