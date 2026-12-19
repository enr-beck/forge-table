package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The fuzz bot's promise (phase 036): the same game seed and bot seed play the same game. Forge draws random numbers
 * only on its game thread and its AI threads, and the bot acts only when Forge waits for it, so two runs must make
 * the same decisions on the same states. Compared: every decision with the state it was made on, without stack ids
 * and the AI's name (see FuzzBot.normalized).
 */
class FuzzRepeatTest {

    /** A game of 16 turns with spells, combat, ability and mana choices and ignored clicks (game 5 of run seed 1). */
    private static final FuzzGame.Setup SETUP =
            new FuzzGame.Setup(595744385, 521901431, "mardu.txt", "azorius.txt", "hard");

    @Test
    void sameSeedsPlayTheSameGame() throws Exception {
        FuzzSettings settings = FuzzSettings.fromProperties();
        FuzzGame.Result first = FuzzGame.play(SETUP, settings, true);
        FuzzGame.Result second = FuzzGame.play(SETUP, settings, true);
        assertFalse(first.outcome().failed(), "first game failed: " + first.outcome());
        assertTrue(first.decisions().size() > 20, "too short to say much: " + first.outcome());
        List<String> a = comparable(first.decisions());
        List<String> b = comparable(second.decisions());
        for (int i = 0; i < Math.min(a.size(), b.size()); i++) {
            assertEquals(a.get(i), b.get(i), "decision " + i + " differs; repeat: " + SETUP.repeatCommand());
        }
        assertEquals(a.size(), b.size(), "number of decisions");
        assertEquals(first.outcome().kind(), second.outcome().kind());
        assertEquals(first.outcome().turn(), second.outcome().turn());
    }

    private static List<String> comparable(List<FuzzBot.Decision> decisions) {
        return decisions.stream()
                .map(d -> (d.turn() + " " + d.phase() + " | " + d.what() + " -> " + d.choice() + "\n" + d.state())
                        .replaceAll("stack \\d+", "stack ?"))
                .toList();
    }
}
