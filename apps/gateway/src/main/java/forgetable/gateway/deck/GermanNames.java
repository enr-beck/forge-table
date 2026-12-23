package forgetable.gateway.deck;

import forge.card.CardRules;
import forge.card.ICardFace;
import forge.localinstance.properties.ForgeConstants;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Predicate;
import java.util.stream.Stream;

/**
 * The German card names that come with Forge (res/languages/cardnames-de-DE.txt, phase 081), for the client's setting
 * "Card names" and the card search. Read here instead of with Forge's CardTranslation: that one switches the language
 * of the whole program, so every player would get German texts. Only the names are used; the file's rules texts of
 * older cards are outdated. Requires ForgeBootstrap.init().
 */
public final class GermanNames {

    private static final String FILE = "cardnames-de-DE.txt";

    private GermanNames() {}

    /** Java creates this inner class on first use, so the file (8 MB) is read once and only if somebody needs it. */
    private static final class Loaded {
        static final Map<String, String> NAMES = withForest(readForges());
    }

    /**
     * English name of a card face -> its German name, in alphabetical order. Faces without a German name, or with
     * the same one, are missing.
     */
    public static Map<String, String> all() {
        return Loaded.NAMES;
    }

    /** The card's German name as the client shows it: the name of its main face, else its English name. */
    static String of(CardRules rules) {
        String name = rules.getName();
        return all().getOrDefault(name, all().getOrDefault(rules.getMainPart().getName(), name));
    }

    /** True if the test holds for the German name (in lower case) of one of the card's faces. */
    static boolean anyFace(CardRules rules, Predicate<String> test) {
        for (ICardFace face : rules.getAllFaces()) {
            String german = all().get(face.getName());
            if (german != null && test.test(german.toLowerCase(Locale.ROOT))) {
                return true;
            }
        }
        return false;
    }

    /**
     * Forge's list with the one basic land it leaves in English. Remove when
     * GermanNamesTest.forgeStillHasNoGermanNameForForest fails.
     */
    private static Map<String, String> withForest(Map<String, String> forges) {
        Map<String, String> names = new TreeMap<>(forges);
        names.putIfAbsent("Forest", "Wald");
        return Collections.unmodifiableMap(names);
    }

    /** Lines look like "Shock|Schock|Spontanzauber|rules text"; "Name $C" is a variant with the same name. */
    static Map<String, String> parse(Stream<String> lines) {
        Map<String, String> names = new TreeMap<>();
        lines.forEach(line -> {
            List<String> parts = List.of(line.split("\\|", 3));
            if (parts.size() < 2) {
                return;
            }
            String english = parts.get(0).replaceFirst("\\s*\\$.*$", "").strip();
            String german = parts.get(1).strip();
            if (!english.isEmpty() && !german.isEmpty() && !german.equals(english)) {
                names.putIfAbsent(english, german);
            }
        });
        return Collections.unmodifiableMap(names);
    }

    /** Forge's own list, as it is. */
    static Map<String, String> readForges() {
        try (Stream<String> lines = Files.lines(Path.of(ForgeConstants.LANG_DIR, FILE), StandardCharsets.UTF_8)) {
            return parse(lines);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
