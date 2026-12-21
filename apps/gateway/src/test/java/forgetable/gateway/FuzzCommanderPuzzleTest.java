package forgetable.gateway;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/**
 * The Commander games (3 or 4 seats, two bots, AI for the other seats; phase 050) and puzzle games (phase 053) of the
 * fuzz test. They are a class of their own so that CI plays them in another JVM than FuzzTest's constructed games,
 * at the same time (phase 057). Everything else, also the settings, as in {@link FuzzTest}. Summary:
 * target/fuzz/summary-commander-puzzle.txt.
 */
class FuzzCommanderPuzzleTest {

    private static final List<FuzzGame.Result> results = new ArrayList<>();

    @TestFactory
    Stream<DynamicTest> games() throws Exception {
        FuzzSettings settings = FuzzSettings.fromProperties();
        List<FuzzGame.Setup> all = new ArrayList<>();
        IntStream.range(0, settings.commanderGames())
                .forEach(i -> all.add(FuzzGame.setup(FuzzGame.COMMANDER, settings.seed(), i)));
        IntStream.range(0, settings.puzzleGames())
                .forEach(i -> all.add(FuzzGame.setup(FuzzGame.PUZZLE, settings.seed(), i)));
        return FuzzTest.games(settings, FuzzGame.COMMANDER + "," + FuzzGame.PUZZLE, all, results);
    }

    @AfterAll
    static void summary() throws Exception {
        FuzzTest.summary(results, "summary-commander-puzzle.txt");
    }
}
