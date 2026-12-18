package forgetable.gateway.forge;

import java.util.concurrent.CountDownLatch;

/**
 * Lets a player's click into Forge only while Forge's game thread is parked waiting for input.
 *
 * <p>Why: Forge's game thread, the GUI thread and the seat's action thread all walk the game graph
 * when they send something to the client ({@code ProtocolGuiGame.updateGameView} →
 * {@code DeltaSyncManager}), and that walk is meant for one thread at a time. A fast client can
 * click while the prompt is still being shown; two walks then run at once and one fails with a
 * ConcurrentModificationException. With the gate the click waits until the game thread is parked,
 * and the game thread waits until the click is fully handled before it goes on. The prompt's
 * display on the GUI thread is the caller's part (Seat waits for the GUI thread inside the action).
 *
 * <p>Java note: {@code synchronized (lock)} lets only one thread at a time into the block;
 * {@code lock.wait()} gives the lock up while waiting and {@code lock.notifyAll()} wakes the waiters.
 */
public final class InputGate {

    private final Object lock = new Object();
    /** The latch the game thread is parked on, or null while it is running. */
    private CountDownLatch pending;

    /** Game thread: wait for the player's input (Forge's IGuiGame.awaitInput). */
    public void awaitInput(CountDownLatch done) throws InterruptedException {
        synchronized (lock) {
            pending = done;
            lock.notifyAll();
        }
        try {
            done.await();
        } finally {
            // blocks while a click is still being handled, so the game thread never runs alongside it
            synchronized (lock) {
                if (pending == done) {
                    pending = null;
                }
            }
        }
    }

    /**
     * Action thread: run a click once the game thread waits for input. A click that arrives while
     * the game thread is busy (still showing the prompt, or in the AI's turn) waits for the next prompt.
     */
    public void runWhenAwaitingInput(Runnable action) throws InterruptedException {
        synchronized (lock) {
            // a released latch means the input is over even if the game thread has not woken up yet
            while (pending == null || pending.getCount() == 0) {
                lock.wait();
            }
            action.run();
        }
    }

    /**
     * Action thread: run something that may end the current prompt but must not wait for one
     * (yield settings: Forge passes priority right away if a prompt is open). A parked game thread
     * stays parked until it is done; a running game thread is not stopped.
     */
    public void runWithoutWaiting(Runnable action) {
        synchronized (lock) {
            action.run();
        }
    }
}
