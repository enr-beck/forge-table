package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;

import forge.ai.PlayerControllerAi;
import forge.game.Game;
import forge.game.GameState;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.localinstance.properties.ForgeConstants;
import forge.util.FileSection;
import forge.util.FileUtil;
import forge.util.ThreadUtil;
import forgetable.gateway.forge.Puzzles;
import java.io.File;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Watches for Forge's fixes: each test asserts a mistake of Forge we work around and fails once Forge has fixed it; the
 * message says what to remove (rule in CLAUDE.md, section 1). Others stand next to the tests of their workaround:
 * search for "forgeStill".
 */
@ExtendWith(TestSeed.class)
class ForgeBugsTest {

    /** The puzzles the gateway leaves out (Puzzles.BROKEN_IN_FORGE): Forge crashes while it sets up their board. */
    @ParameterizedTest
    @ValueSource(strings = {"PS_ELD4", "PS_NEO4", "PS_ONE2", "PS_THB4"})
    void forgeStillCannotSetUpThisPuzzle(String id) throws Exception {
        try (Scenario s = Scenario.start("kicker")) {
            assertNull(Puzzles.find(id), "left out of the list");
            Game game = s.game();
            assertInstanceOf(
                    RuntimeException.class,
                    crashOnGameThread(() -> board(id).applyToGame(game)),
                    "Forge sets up " + id + " now: remove it from Puzzles.BROKEN_IN_FORGE and from this test");
        }
    }

    /** The check above can tell: a puzzle that works does not crash on the same way. */
    @Test
    void aWorkingPuzzleIsSetUpWithoutACrash() throws Exception {
        try (Scenario s = Scenario.start("kicker")) {
            Game game = s.game();
            assertNull(crashOnGameThread(() -> board("INQ01").applyToGame(game)));
        }
    }

    /**
     * With two copies of the card Flashback in its graveyard, the AI asks itself without end whether it would play them:
     * each is a target for the other. That is why FuzzGame never gives the AI the deck NOT_FOR_THE_AI.
     */
    @Test
    void forgeStillAsksItselfWithoutEndAboutFlashback() throws Exception {
        try (Scenario s = Scenario.start("ai-flashback")) {
            // Forge's AI keeps such a card for combat, so it looks for a target only then.
            s.ok();
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            Player ai = s.game().getPlayers().get(1);
            Card card = ai.getCardsIn(ZoneType.Hand).getFirst();
            assertEquals("Flashback", card.getName());
            SpellAbility spell = card.getFirstSpellAbility();
            spell.setActivatingPlayer(ai);
            assertInstanceOf(
                    StackOverflowError.class,
                    crashOnGameThread(() ->
                            ((PlayerControllerAi) ai.getController()).getAi().canPlaySa(spell)),
                    "Forge's AI can handle Flashback now: remove FuzzGame.NOT_FOR_THE_AI and this test");
        }
    }

    /** The puzzle's board alone, without the goal card (which needs a puzzle room). */
    private static GameState board(String id) {
        File file = new File(ForgeConstants.PUZZLE_DIR, id + ".pzl");
        GameState board = new GameState();
        board.parse(FileSection.parseSections(FileUtil.readFile(file)).get("state"));
        return board;
    }

    /**
     * Runs this on one of Forge's game threads, where Forge does such work itself, and returns what it crashed with;
     * null = no crash, also when it is still busy after a while (e.g. it waits for an answer from the player).
     */
    private static Throwable crashOnGameThread(Runnable work) throws InterruptedException {
        FutureTask<Void> task = new FutureTask<>(work, null);
        ThreadUtil.invokeInGameThread(task);
        try {
            task.get(20, TimeUnit.SECONDS);
            return null;
        } catch (ExecutionException e) {
            return e.getCause();
        } catch (TimeoutException e) {
            return null;
        }
    }
}
