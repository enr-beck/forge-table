package forgetable.gateway;

import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/**
 * Fuzz test (phase 037): plays games of a seeded random bot (FuzzBot) against Forge's AI, with sample decks on
 * both sides, and fails for every game that stalls, gets a protocol error, makes Forge report a crash, times out or
 * ends without gameOver. Also Commander games with 3 or 4 seats and Forge puzzles (FuzzGame), and in every game a
 * spectator and the bots themselves must not see hidden cards (FuzzSpectator, FuzzBot). Each failure prints the command that repeats exactly that game; the transcript goes to
 * target/fuzz/.
 *
 * <p>Default: 3 games with a fixed seed, so normal CI stays short and repeatable. More:
 * {@code mvn -q test -Dtest=FuzzTest -Dfuzz.games=200 -Dfuzz.seed=random} (other limits: FuzzSettings).
 *
 * <p>JUnit note: a @TestFactory returns tests made at run time (DynamicTest), here one per game, so every game is
 * reported on its own and one failure does not stop the others. The 5-minute limit of
 * junit-platform.properties applies to the factory only; each game has its own limit (fuzz.gameSeconds).
 */
class FuzzTest {

    private static final List<FuzzGame.Result> results = new ArrayList<>();

    @TestFactory
    Stream<DynamicTest> games() throws Exception {
        FuzzSettings settings = FuzzSettings.fromProperties();
        List<FuzzGame.Setup> setups;
        if (settings.only() != null) {
            setups = List.of(settings.only());
        } else {
            List<String> decks = FuzzGame.sampleDecks();
            System.err.println("FUZZ seed " + settings.seed() + ", " + settings.games() + " constructed, "
                    + settings.commanderGames() + " Commander, " + settings.puzzleGames() + " puzzle games");
            List<FuzzGame.Setup> all = new ArrayList<>();
            IntStream.range(0, settings.games()).forEach(i -> all.add(FuzzGame.setup(settings.seed(), i, decks)));
            IntStream.range(0, settings.commanderGames())
                    .forEach(i -> all.add(FuzzGame.setup(FuzzGame.COMMANDER, settings.seed(), i)));
            IntStream.range(0, settings.puzzleGames())
                    .forEach(i -> all.add(FuzzGame.setup(FuzzGame.PUZZLE, settings.seed(), i)));
            setups = all;
        }
        return setups.stream().map(setup -> DynamicTest.dynamicTest(name(setup), () -> run(setup, settings)));
    }

    private static String name(FuzzGame.Setup s) {
        String what = switch (s.mode()) {
            case FuzzGame.CONSTRUCTED -> s.deck() + " vs " + s.aiDeck();
            case FuzzGame.COMMANDER -> "Commander, " + s.seats() + " seats";
            default -> s.mode();
        };
        return what + " (AI " + (s.aiLevel() == null ? "default" : s.aiLevel()) + ", game seed " + s.gameSeed()
                + ", bot seed " + s.botSeed() + ")";
    }

    private static void run(FuzzGame.Setup setup, FuzzSettings settings) throws Exception {
        FuzzGame.Result result = FuzzGame.play(setup, settings, false);
        synchronized (results) {
            results.add(result);
        }
        FuzzBot.Outcome o = result.outcome();
        System.err.printf(
                "FUZZ %s: %s in turn %d after %d decisions (%s)%n",
                name(setup), o.kind(), o.turn(), o.decisions(), o.detail());
        if (o.failed()) {
            String text = "fuzz game failed: " + o.kind() + " (" + o.detail() + ") " + o.problems()
                    + "\n  transcript: " + result.transcript().toAbsolutePath()
                    + "\n  repeat: " + setup.repeatCommand();
            System.err.println("FUZZ FAILED " + text);
            throw new AssertionError(text);
        }
    }

    /** One line per game in target/fuzz/summary.txt and a count on stderr. */
    @AfterAll
    static void summary() throws Exception {
        FuzzSettings settings = FuzzSettings.fromProperties();
        StringBuilder out = new StringBuilder();
        int failed = 0;
        java.util.Map<String, Integer> total = new java.util.TreeMap<>();
        synchronized (results) {
            for (FuzzGame.Result r : results) {
                FuzzBot.Outcome o = r.outcome();
                failed += o.failed() ? 1 : 0;
                o.tally().forEach((k, v) -> total.merge(k, v, Integer::sum));
                out.append(o.failed() ? "FAILED " : "ok     ")
                        .append(o.kind())
                        .append(" turn ")
                        .append(o.turn())
                        .append(" decisions ")
                        .append(o.decisions())
                        .append(" ")
                        .append(o.tally())
                        .append(" | ")
                        .append(name(r.setup()))
                        .append(
                                o.failed()
                                        ? " | " + o.detail() + " " + o.problems() + " | "
                                                + r.setup().repeatCommand()
                                        : "")
                        .append('\n');
            }
            System.err.printf("FUZZ SUMMARY %d games, %d failed; the bot did: %s%n", results.size(), failed, total);
        }
        out.append("The bot did (all games): ").append(total).append('\n');
        Files.createDirectories(settings.out());
        Files.writeString(settings.out().resolve("summary.txt"), out);
    }
}
