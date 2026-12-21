package forgetable.gateway.forge;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.CountDownLatch;
import java.util.function.BooleanSupplier;

/**
 * Keeps the players' actions and Forge's game thread of one room apart: an action runs only while the
 * game thread waits (for input, for the answer to a question, or because its game is over).
 *
 * <p>Why: Forge's game thread, the GUI thread and the seats' action threads all walk the game graph
 * when they send something to the client ({@code ProtocolGuiGame.updateGameView} →
 * {@code DeltaSyncManager}), and that walk is meant for one thread at a time. A fast client can
 * click while the prompt is still being shown; two walks then run at once and one fails with a
 * ConcurrentModificationException. With the gate the click waits until the game thread is parked,
 * and the game thread waits until the click is fully handled before it goes on. The prompt's
 * display on the GUI thread is the caller's part (Seat waits for the GUI thread inside the action).
 *
 * <p>Conceding ends the game on the action thread (Forge's {@code Game.setGameOver}: removes the players'
 * controllers, fires the last events). While the game thread runs, that breaks it (NullPointerException in
 * {@code Player.getControllingPlayer}, a game that never ends). So a concede also waits for the game thread,
 * and "next game" waits until the game thread has finished the last one (see {@link #gameEnded}).
 *
 * <p>One gate per room, shared by its seats: there is one game thread, and a concede of one player must
 * also hold it while it waits for the other player.
 *
 * <p>Java note: {@code synchronized (lock)} lets only one thread at a time into the block;
 * {@code lock.wait()} gives the lock up while waiting and {@code lock.notifyAll()} wakes the waiters.
 */
public final class InputGate {

    /** Guards the fields below. Held only briefly, never while an action runs. */
    private final Object lock = new Object();
    /**
     * The latches of the inputs Forge waits for, the newest first; empty while the game thread is running.
     * More than one when an input opens another: paying by hand with a land that asks "Pay 1 life?" waits for
     * the payment on the game thread and for the question on a second thread of Forge's. (A Deque is a list
     * used from its ends, here as a stack: push and peek work on the newest.)
     */
    private final Deque<CountDownLatch> pending = new ArrayDeque<>();
    /** Questions the game thread waits for an answer to (it is parked meanwhile). */
    private int questions;
    /** The game (Forge's GameView) whose game thread is done with it; null before the first one ends. */
    private Object endedGame;
    /** Actions being handled; the game thread must not go on until there are none. */
    private int running;
    /** A runWhenGameWaits action (concede, draw offer, hand order) is waiting for the game thread or running. */
    private boolean gameWaitsActionRunning;

    /** Game thread: wait for the player's input (Forge's IGuiGame.awaitInput). */
    public void awaitInput(CountDownLatch done) throws InterruptedException {
        synchronized (lock) {
            pending.push(done);
            lock.notifyAll();
        }
        try {
            done.await();
        } finally {
            synchronized (lock) {
                // a click may have released the latch but still be busy: wait until it is done
                while (running > 0) {
                    lock.wait();
                }
                pending.remove(done); // an input below it is open again
                lock.notifyAll(); // this input is over: a click waiting for it must notice
            }
        }
    }

    /**
     * Game thread only: about to wait for the answer to a question (JsonGuiRemote.sendAndWait). Not for a
     * question asked inside an action (a click that makes Forge ask back): that is not the game thread.
     * Call {@link #questionAnswered} once the answer is there.
     */
    public void questionAsked() {
        synchronized (lock) {
            questions++;
            lock.notifyAll();
        }
    }

    /** Game thread: the question is answered; goes on only once no action is running (as in awaitInput). */
    public void questionAnswered() {
        boolean interrupted = false;
        synchronized (lock) {
            questions--;
            while (running > 0) {
                try {
                    lock.wait();
                } catch (InterruptedException e) {
                    interrupted = true; // room shut down: finish waiting, then pass the interrupt on
                }
            }
            lock.notifyAll();
        }
        if (interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Game thread, after the game is over and its last events are sent (Forge's end-of-game hook): from now on
     * the game thread does not touch this game any more, so a concede or "next game" for it need not wait.
     */
    public void gameEnded(Object game) {
        synchronized (lock) {
            endedGame = game;
            lock.notifyAll();
        }
    }

    /**
     * Action thread: run a click once the game thread waits for input. {@code stillOpen} tells whether
     * the prompt the click was meant for is still Forge's current one; if not, the click is dropped
     * (late click, second click of a double click) instead of answering the next prompt.
     */
    public void runWhenAwaitingInput(BooleanSupplier stillOpen, Runnable action) throws InterruptedException {
        synchronized (lock) {
            while (true) {
                if (!stillOpen.getAsBoolean()) {
                    return;
                }
                // a released latch means the input is over even if the game thread has not woken up yet
                if (parkedOnInput()) {
                    break;
                }
                lock.wait(); // Forge has set the prompt but the game thread is not parked yet
            }
            running++;
        }
        finish(action);
    }

    /**
     * Action thread: run something that may end the current prompt but must not wait for one
     * (yield settings: Forge passes priority right away if a prompt is open). A parked game thread
     * stays parked until it is done; a running game thread is not stopped.
     */
    public void runWithoutWaiting(Runnable action) {
        synchronized (lock) {
            running++;
        }
        finish(action);
    }

    /**
     * Action thread: run a concede once the game thread of {@code game} waits (for any player's input or
     * answer) or is done with that game; it stays parked until the action is done. After {@code limit} the
     * action runs anyway (a game thread that never waits again, e.g. after a crash), as it did before the gate.
     *
     * <p>Only one such action runs at a time in a room; a second one waits until the first is done and the game
     * thread waits again. Two players conceding at the same moment otherwise ran Forge's end-of-game checks
     * ({@code GameAction.checkGameOverCondition}, {@code Game.onPlayerLost}) side by side: with four players Forge
     * then took its two-player branch, revealed the face-down cards of everybody still in the game and waited for a
     * player who was already out to close that dialog (FuzzTest, CI run 50836809631).
     */
    public void runWhenGameWaits(Object game, Duration limit, Runnable action) throws InterruptedException {
        synchronized (lock) {
            while (gameWaitsActionRunning) {
                lock.wait(); // the other action ends at the latest with its own limit and FT_REPLY_TIMEOUT_SECONDS
            }
            gameWaitsActionRunning = true;
            try {
                long deadline = System.nanoTime() + limit.toNanos();
                while (!parkedOnInput() && questions == 0 && endedGame != game) {
                    long left = deadline - System.nanoTime();
                    if (left <= 0) {
                        break;
                    }
                    lock.wait(Math.max(1, left / 1_000_000));
                }
            } catch (InterruptedException e) {
                gameWaitsActionRunning = false;
                lock.notifyAll();
                throw e;
            }
            running++;
        }
        try {
            finish(action);
        } finally {
            synchronized (lock) {
                gameWaitsActionRunning = false;
                lock.notifyAll();
            }
        }
    }

    /**
     * Action thread: wait until the game thread is done with {@code game} (at most {@code limit}). Forge's
     * HostedMatch must not end a game and start the next ("next game", quitting the match) while the old
     * game thread still sends that game's last events: both threads would walk the same game graph.
     */
    public void awaitGameEnded(Object game, Duration limit) throws InterruptedException {
        long deadline = System.nanoTime() + limit.toNanos();
        synchronized (lock) {
            while (endedGame != game) {
                long left = deadline - System.nanoTime();
                if (left <= 0) {
                    return;
                }
                lock.wait(Math.max(1, left / 1_000_000));
            }
        }
    }

    /** Whether the game thread is parked on an input that is still open. Call with the lock held. */
    private boolean parkedOnInput() {
        return !pending.isEmpty() && pending.peek().getCount() > 0;
    }

    private void finish(Runnable action) {
        try {
            action.run();
        } finally {
            synchronized (lock) {
                running--;
                lock.notifyAll();
            }
        }
    }
}
