package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The fuzz bot's promise (phase 037): the same game seed and bot seed play the same game. Forge draws random numbers
 * only on its game thread and its AI threads, and the bot acts only when Forge waits for it, so two runs must make
 * the same decisions on the same states. Compared: every decision (what the bot sent) with the state it was made on
 * (without stack ids and the AI's name, see FuzzBot.normalized) and the number of Forge's random draws so far.
 *
 * <p>Not compared: the prompt text and button labels the bot saw. Forge sends some of them from other threads in no
 * fixed order (e.g. "Undo" or "End Turn" on the same priority prompt; a "Pay Mana Cost" display that arrives just
 * after the payment ended), so the last display can differ between two runs while the game is the same. Fuzz games
 * use AI profiles without the time-limited Monte Carlo search (FuzzAiProfiles), else the AI itself would differ.
 */
class FuzzRepeatTest {

    /**
     * A game of 12 turns with spells, combat, choices, cancelled prompts and ignored clicks (game 4 of run seed 1,
     * about 15 s; phase 057 chose it instead of a 16-turn game to keep CI short).
     */
    private static final FuzzGame.Setup SETUP = FuzzGame.Setup.constructed(
            194110086, 424411514, "esper-pixie-bounce.txt", "rakdos-gev-lizards.txt", "hard");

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
            assertEquals(
                    a.get(i),
                    b.get(i),
                    "decision " + i + " differs (both runs in target/fuzz/*-run*.jsonl); repeat: "
                            + SETUP.repeatCommand());
        }
        assertEquals(a.size(), b.size(), "number of decisions");
        assertEquals(first.outcome().kind(), second.outcome().kind());
        assertEquals(first.outcome().turn(), second.outcome().turn());
    }

    private static List<String> comparable(List<FuzzBot.Decision> decisions) {
        return decisions.stream()
                .map(d -> (d.turn() + " " + d.phase() + " draws " + d.draws() + " -> " + d.choice() + "\n" + d.state())
                        .replaceAll("stack \\d+", "stack ?"))
                .toList();
    }
}
