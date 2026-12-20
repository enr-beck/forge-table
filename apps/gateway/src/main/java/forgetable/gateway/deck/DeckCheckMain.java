package forgetable.gateway.deck;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Forge's verdict on one deck list on the command line, the same as in the deck editor ({@link DeckCheck}).
 * Used by the skill add-sample-deck before a list becomes a sample deck.
 *
 * Usage: DeckCheckMain <deck.txt>. Exit codes: 0 = legal in at least one format, 1 = in none, 64 = bad arguments.
 */
public final class DeckCheckMain {

    private DeckCheckMain() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 1) {
            System.err.println("Usage: DeckCheckMain <deck.txt>");
            System.exit(64);
        }
        String text = Files.readString(Path.of(args[0]), StandardCharsets.UTF_8);
        ForgeBootstrap.init(Config.forgeAssetsDir());
        DeckCheck.Legality legality = DeckCheck.legality(text);
        System.out.println("COLORS " + DeckCheck.colors(text));
        System.out.println("LEGAL " + String.join(", ", legality.formats()));
        legality.unknownCards().forEach(name -> System.out.println("UNKNOWN " + name));
        legality.problems().forEach(problem -> System.out.println("PROBLEM " + oneLine(problem)));
        legality.formatProblems().forEach(p -> System.out.println("NOT " + p.format() + ": " + oneLine(p.problem())));
        // Forge keeps some non-daemon threads alive; end the JVM explicitly.
        System.exit(legality.formats().isEmpty() ? 1 : 0);
    }

    private static String oneLine(String text) {
        return text.strip().replaceAll("\\s*\\R\\s*", "; ");
    }
}
