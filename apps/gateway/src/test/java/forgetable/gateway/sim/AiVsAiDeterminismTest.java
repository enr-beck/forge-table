package forgetable.gateway.sim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import forge.deck.Deck;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.ForgeBootstrap;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/**
 * Phase 030: an AI-vs-AI game is decided by its seed alone. The same seed twice gives the same game log,
 * line by line; another seed gives another game. If this fails after a Forge update, Forge's AI has
 * started to use a random source other than MyRandom (or a second thread): look at the first line where
 * the two logs in target/ differ.
 */
class AiVsAiDeterminismTest {

    private static final long SEED = 4242;
    private static final int TIMEOUT_SECONDS = 120;

    private static Deck deck1;
    private static Deck deck2;

    @BeforeAll
    static void initForge() throws Exception {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        deck1 = ForgeDecks.fromFile(Path.of("../../decks/backup/red-aggro.txt"));
        deck2 = ForgeDecks.fromFile(Path.of("../../decks/backup/green-stompy.txt"));
    }

    @Test
    @Timeout(value = 6, unit = TimeUnit.MINUTES)
    void sameSeedPlaysTheSameGame() throws Exception {
        AiVsAiGame.Result first = AiVsAiGame.play(deck1, deck2, SEED, TIMEOUT_SECONDS);
        AiVsAiGame.Result second = AiVsAiGame.play(deck1, deck2, SEED, TIMEOUT_SECONDS);
        Path firstLog = Path.of("target", "sim-determinism-1.jsonl");
        Path secondLog = Path.of("target", "sim-determinism-2.jsonl");
        AiVsAiMain.writeLog(firstLog, first, deck1, deck2);
        AiVsAiMain.writeLog(secondLog, second, deck1, deck2);

        assertFalse(first.timedOut(), "the game should end well within " + TIMEOUT_SECONDS + " s");
        assertNotNull(first.winner(), "these two decks do not draw");
        List<String> a = Files.readAllLines(firstLog);
        List<String> b = Files.readAllLines(secondLog);
        for (int i = 0; i < Math.min(a.size(), b.size()); i++) {
            assertEquals(a.get(i), b.get(i), "first difference in line " + (i + 1) + " of " + firstLog);
        }
        assertEquals(a.size(), b.size(), "same lines, but one log is longer");

        AiVsAiGame.Result other = AiVsAiGame.play(deck1, deck2, SEED + 1, TIMEOUT_SECONDS);
        assertNotEquals(first.log(), other.log(), "another seed should give another game");
    }
}
