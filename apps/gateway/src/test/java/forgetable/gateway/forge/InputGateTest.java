package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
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
    void clickWhosePromptIsOverIsDropped() throws Exception {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        gate.runWhenAwaitingInput(() -> false, () -> log.add("late click")); // returns, does not wait

        // the prompt ends while the click waits for the game thread to park
        AtomicBoolean open = new AtomicBoolean(true);
        Thread click = new Thread(() -> {
            try {
                gate.runWhenAwaitingInput(open::get, () -> log.add("overtaken click"));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        click.start();
        click.join(200);
        assertTrue(click.isAlive(), "prompt set, game thread not parked yet: the click waits");
        open.set(false);
        CountDownLatch released = new CountDownLatch(1);
        released.countDown();
        gate.awaitInput(released);
        click.join(2000);
        assertFalse(click.isAlive());
        assertEquals(List.of(), log);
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

    private static void run(InputGate gate, Runnable action) {
        try {
            gate.runWhenAwaitingInput(() -> true, action);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
