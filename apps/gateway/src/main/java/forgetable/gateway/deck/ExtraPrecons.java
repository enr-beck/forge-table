package forgetable.gateway.deck;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;

/**
 * What Forge does not have about preconstructed decks (phase 084): the lists of decks it does not ship, and what
 * its own quest decks are (kind, set, year; Forge knows the set of most, the kind of none). Both come from src/main/resources/precons.json, written by
 * scripts/import-precons.mjs.
 */
final class ExtraPrecons {

    /** deck = lines as in DeckText's format; kind = PreconKind of the protocol. */
    record Extra(String name, String kind, String set, String setName, int year, List<String> deck) {}

    /** set, setName and year are null for the few decks the source does not have. */
    record Info(String kind, String set, String setName, Integer year) {}

    /** The whole file. source = where the lists are from, with its licence. */
    private record Content(String source, Map<String, Info> forgeDecks, List<Extra> decks) {}

    private static final Content CONTENT = read();

    private ExtraPrecons() {}

    static List<Extra> decks() {
        return CONTENT.decks();
    }

    /** "other" without a set for a deck a newer Forge added: run the script again then. */
    static Info aboutForgeDeck(String name) {
        return CONTENT.forgeDecks().getOrDefault(name, new Info("other", null, null, null));
    }

    private static Content read() {
        // A file from src/main/resources ends up on the classpath, inside the jar; it is read as a stream.
        try (InputStream in = ExtraPrecons.class.getResourceAsStream("/precons.json")) {
            return new ObjectMapper().readValue(in, Content.class);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
