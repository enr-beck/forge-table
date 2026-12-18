package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

/** The gate behind the PhaseStopsTest ConcurrentModificationException (phase 008): clicks and game thread never overlap. */
class InputGateTest {

    @Test
    void clickWaitsUntilTheGameThreadAwaitsInput() throws Exception {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        CountDownLatch input = new CountDownLatch(1);

        Thread click = new Thread(() -> run(gate, () -> {
            log.add("click");
            input.countDown();
        }));
        click.start();
        click.join(200);
        assertTrue(click.isAlive(), "no input yet: the click must wait");
        assertTrue(log.isEmpty());

        Thread game = new Thread(() -> {
            try {
                gate.awaitInput(input);
                log.add("game resumed");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        game.start();
        click.join(2000);
        game.join(2000);
        assertEquals(List.of("click", "game resumed"), log);
    }

    @Test
    void gameThreadResumesOnlyAfterTheClickIsHandled() throws Exception {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        CountDownLatch input = new CountDownLatch(1);
        CountDownLatch gameResumed = new CountDownLatch(1);

        Thread game = new Thread(() -> {
            try {
                gate.awaitInput(input);
                log.add("game resumed");
                gameResumed.countDown();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        game.start();

        run(gate, () -> {
            input.countDown(); // like Forge's stop(): releases the game thread in the middle of the click
            try {
                assertFalse(gameResumed.await(200, TimeUnit.MILLISECONDS), "game thread ran during the click");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            log.add("click done");
        });
        assertTrue(gameResumed.await(2, TimeUnit.SECONDS));
        assertEquals(List.of("click done", "game resumed"), log);
    }

    @Test
    void secondClickWaitsForTheNextInput() throws Exception {
        InputGate gate = new InputGate();
        CountDownLatch first = new CountDownLatch(1);
        Thread game = new Thread(() -> {
            try {
                gate.awaitInput(first);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        game.start();
        run(gate, first::countDown);

        Thread second = new Thread(() -> run(gate, () -> { }));
        second.start();
        second.join(200);
        assertTrue(second.isAlive(), "the first input is over: the second click waits for the next one");
        second.interrupt();
        second.join(2000);
        game.join(2000);
    }

    @Test
    void yieldSettingsRunWithoutAPromptButKeepTheGameThreadParked() throws Exception {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        gate.runWithoutWaiting(() -> log.add("no prompt open"));
        assertEquals(List.of("no prompt open"), log);

        CountDownLatch input = new CountDownLatch(1);
        Thread game = new Thread(() -> {
            try {
                gate.awaitInput(input);
                log.add("game resumed");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        game.start();
        run(gate, () -> { }); // returns once the game thread is parked
        gate.runWithoutWaiting(() -> {
            input.countDown(); // like Forge passing priority right away
            log.add("yield applied");
        });
        game.join(2000);
        assertEquals(List.of("no prompt open", "yield applied", "game resumed"), log);
    }

    @Test
    void dropClicksReleasesTheWaitingClickAndLaterOnesUntilAccepted() throws Exception {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        Thread clicks = new Thread(() -> {
            run(gate, () -> log.add("waiting click"));
            run(gate, () -> log.add("click queued behind it"));
            gate.acceptClicks(); // what the concede does first
            run(gate, () -> log.add("new click"));
        });
        clicks.start();
        clicks.join(200);
        assertTrue(clicks.isAlive(), "no input yet: the click must wait");

        gate.dropClicks();
        clicks.join(200);
        assertTrue(clicks.isAlive(), "after acceptClicks a click waits again");
        assertTrue(log.isEmpty());

        CountDownLatch input = new CountDownLatch(1);
        Thread game = new Thread(() -> {
            try {
                gate.awaitInput(input);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        game.start();
        clicks.join(2000);
        assertEquals(List.of("new click"), log);
        input.countDown();
        game.join(2000);
    }

    private static void run(InputGate gate, Runnable action) {
        try {
            gate.runWhenAwaitingInput(action);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
