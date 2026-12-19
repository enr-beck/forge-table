package forgetable.gateway.sim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.deck.Deck;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.ForgeBootstrap;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Phase 031: regression tests from seeds. For each seed below, the whole game log of an AI-vs-AI game is kept
 * in src/test/resources/sim-golden/ (a "golden file": the expected output, checked in). The test plays the
 * game again and compares line by line, so any change in how Forge or the gateway plays shows up as the
 * first line that differs.
 *
 * After a Forge update or a changed deck the logs are expected to change. Then write them again, look at
 * the diff and commit it:
 *   cd apps/gateway && mvn -q test -Dtest=AiVsAiGoldenTest -Dsim.golden.update=true 2>&1 | tail -40
 *   git diff --stat src/test/resources/sim-golden
 *
 * More seeds: add the number to @ValueSource and run the update command once.
 */
class AiVsAiGoldenTest {

    private static final Path GOLDEN_DIR = Path.of("src", "test", "resources", "sim-golden");
    private static final Path ACTUAL_DIR = Path.of("target", "sim-golden");
    private static final int TIMEOUT_SECONDS = 120;

    private static Deck deck1;
    private static Deck deck2;

    @BeforeAll
    static void initForge() throws Exception {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        deck1 = ForgeDecks.fromFile(Path.of("../../decks/backup/red-aggro.txt"));
        deck2 = ForgeDecks.fromFile(Path.of("../../decks/backup/green-stompy.txt"));
    }

    // A @ParameterizedTest runs once per value; here once per seed.
    @ParameterizedTest(name = "seed {0}")
    @ValueSource(longs = {101, 202, 303})
    @Timeout(value = 3, unit = TimeUnit.MINUTES)
    void gameMatchesItsGoldenLog(long seed) throws Exception {
        AiVsAiGame.Result result = AiVsAiGame.play(deck1, deck2, seed, TIMEOUT_SECONDS);
        String fileName = deck1.getName() + "-vs-" + deck2.getName() + "-" + seed + ".jsonl";
        Path golden = GOLDEN_DIR.resolve(fileName);
        Path actual = ACTUAL_DIR.resolve(fileName);
        AiVsAiMain.writeLog(actual, result, deck1, deck2);

        if (Boolean.getBoolean("sim.golden.update")) {
            Files.createDirectories(GOLDEN_DIR);
            Files.copy(actual, golden, StandardCopyOption.REPLACE_EXISTING);
            System.out.println("Golden log written: " + golden);
            return;
        }
        assertTrue(
                Files.exists(golden),
                "No golden log " + golden
                        + " yet. Write it: mvn -q test -Dtest=AiVsAiGoldenTest -Dsim.golden.update=true");
        List<String> expected = Files.readAllLines(golden);
        List<String> played = Files.readAllLines(actual);
        for (int i = 0; i < Math.min(expected.size(), played.size()); i++) {
            assertEquals(
                    expected.get(i),
                    played.get(i),
                    "Seed " + seed + " played differently from line " + (i + 1) + " on (this game: " + actual
                            + "). If Forge or a deck changed on purpose, write the golden logs again (see class comment).");
        }
        assertEquals(expected.size(), played.size(), "Seed " + seed + ": same lines, but one log is longer");
    }
}
