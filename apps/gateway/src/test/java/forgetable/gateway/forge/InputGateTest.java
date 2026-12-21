package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;

/**
 * The gate behind the PhaseStopsTest ConcurrentModificationException (phase 008): clicks and game thread never
 * overlap. Since the end-of-game race (BestOfThreeTest, RoomGameTest): neither do a concede and "next game".
 */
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

    /**
     * Paying by hand with a land that asks back ("Pay 1 life?", phase 032): Forge opens the question over the
     * payment, on another thread. Once it is answered, the payment is still open and must take clicks again.
     */
    @Test
    void theOuterInputTakesClicksAgainAfterANestedOne() throws Exception {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        CountDownLatch payment = new CountDownLatch(1);
        CountDownLatch question = new CountDownLatch(1);
        Thread game = parkedOn(gate, payment);
        run(gate, () -> log.add("tap the land"));
        Thread manaAbility = parkedOn(gate, question);
        run(gate, () -> {
            log.add("answer");
            question.countDown();
        });
        manaAbility.join(2000);

        Thread click = new Thread(() -> run(gate, () -> {
            log.add("cancel");
            payment.countDown();
        }));
        click.setDaemon(true);
        click.start();
        click.join(2000);
        game.join(2000);
        assertEquals(List.of("tap the land", "answer", "cancel"), log);
        assertFalse(game.isAlive());
    }

    /** A thread waiting in awaitInput for this latch; returns once it is parked. */
    private static Thread parkedOn(InputGate gate, CountDownLatch input) throws InterruptedException {
        Thread thread = new Thread(() -> {
            try {
                gate.awaitInput(input);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        thread.setDaemon(true);
        thread.start();
        while (thread.getState() != Thread.State.WAITING) {
            Thread.sleep(5);
        }
        return thread;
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
        run(gate, () -> {}); // returns once the game thread is parked
        gate.runWithoutWaiting(() -> {
            input.countDown(); // like Forge passing priority right away
            log.add("yield applied");
        });
        game.join(2000);
        assertEquals(List.of("no prompt open", "yield applied", "game resumed"), log);
    }

    @Test
    void concedeWaitsUntilTheGameThreadWaitsAndHoldsItMeanwhile() throws Exception {
        InputGate gate = new InputGate();
        Object game = new Object();
        List<String> log = new CopyOnWriteArrayList<>();
        CountDownLatch input = new CountDownLatch(1);

        Thread concede = new Thread(() -> concede(gate, game, Duration.ofSeconds(10), () -> {
            log.add("concede");
            input.countDown(); // like Forge releasing the inputs when the game is over
            sleep(100);
            log.add("concede done");
        }));
        concede.start();
        concede.join(200);
        assertTrue(concede.isAlive(), "the game thread is still running: the concede waits");

        // the game thread parks for input (of any player of the room)
        Thread gameThread = new Thread(() -> {
            try {
                gate.awaitInput(input);
                log.add("game resumed");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        gameThread.start();
        concede.join(2000);
        gameThread.join(2000);
        assertEquals(List.of("concede", "concede done", "game resumed"), log);
    }

    @Test
    void concedeRunsWhileTheGameThreadWaitsForAnAnswer() throws Exception {
        InputGate gate = new InputGate();
        Object game = new Object();
        List<String> log = new CopyOnWriteArrayList<>();
        CountDownLatch answer = new CountDownLatch(1);

        Thread gameThread = new Thread(() -> {
            gate.questionAsked();
            try {
                answer.await();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            gate.questionAnswered();
            log.add("game resumed");
        });
        gameThread.start();
        concede(gate, game, Duration.ofSeconds(10), () -> {
            answer.countDown(); // like cancelling the open questions
            sleep(100);
            log.add("concede done");
        });
        gameThread.join(2000);
        assertEquals(List.of("concede done", "game resumed"), log);
    }

    @Test
    void nextGameWaitsUntilTheGameThreadIsDoneWithTheGame() throws Exception {
        InputGate gate = new InputGate();
        Object first = new Object();
        Object second = new Object();
        List<String> log = new CopyOnWriteArrayList<>();

        Thread next = new Thread(() -> {
            try {
                gate.awaitGameEnded(first, Duration.ofSeconds(10));
                log.add("next game");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        next.start();
        next.join(200);
        assertTrue(next.isAlive(), "the game thread still sends the last events: next game waits");
        log.add("game thread done");
        gate.gameEnded(first);
        next.join(2000);
        assertEquals(List.of("game thread done", "next game"), log);

        // a game that has ended needs no wait, a concede of it neither; the next game is a new one
        concede(gate, first, Duration.ofSeconds(10), () -> log.add("late concede"));
        long start = System.nanoTime();
        gate.awaitGameEnded(second, Duration.ofMillis(300));
        assertTrue(System.nanoTime() - start >= 250_000_000L, "waited for the second game up to the limit");
        assertEquals(List.of("game thread done", "next game", "late concede"), log);
    }

    /**
     * Two players of a four-player game concede at the same moment (FuzzTest, CI run 50836809631): the second
     * concede starts only after the first is done, never beside it.
     */
    @Test
    void twoConcedesAtOnceRunOneAfterTheOther() throws Exception {
        InputGate gate = new InputGate();
        Object game = new Object();
        List<String> log = new CopyOnWriteArrayList<>();
        CountDownLatch input = new CountDownLatch(1);
        Thread gameThread = new Thread(() -> {
            try {
                gate.awaitInput(input); // stays parked: in a 4-player game the others still play
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        gameThread.start();
        Runnable concedeOnce = () -> concede(gate, game, Duration.ofSeconds(10), () -> {
            log.add("start");
            sleep(150);
            log.add("end");
        });
        Thread first = new Thread(concedeOnce);
        Thread second = new Thread(concedeOnce);
        first.start();
        second.start();
        first.join(3000);
        second.join(3000);
        input.countDown();
        gameThread.join(2000);
        assertEquals(List.of("start", "end", "start", "end"), log);
    }

    @Test
    void concedeGoesAheadAfterTheLimitIfTheGameThreadNeverWaits() {
        InputGate gate = new InputGate();
        List<String> log = new CopyOnWriteArrayList<>();
        long start = System.nanoTime();
        concede(gate, new Object(), Duration.ofMillis(300), () -> log.add("concede"));
        assertTrue(System.nanoTime() - start >= 250_000_000L);
        assertEquals(List.of("concede"), log);
    }

    private static void concede(InputGate gate, Object game, Duration limit, Runnable action) {
        try {
            gate.runWhenGameWaits(game, limit, action);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static void run(InputGate gate, Runnable action) {
        try {
            gate.runWhenAwaitingInput(() -> true, action);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
