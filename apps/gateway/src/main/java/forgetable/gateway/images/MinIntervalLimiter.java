package forgetable.gateway.images;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Keeps at least a minimum time between two outgoing requests, across all threads.
 * Scryfall asks for 50–100 ms between API calls (about 10 per second at most).
 *
 * How it works: callers queue up at a lock, and only the first one sleeps. The next interval starts
 * when that caller is really let through, not when it was due: a sleep can end late (by up to ~15 ms
 * on Windows), and with times planned in advance the next caller would then follow too soon.
 */
public final class MinIntervalLimiter {

    private final long intervalNanos;
    /** Like "synchronized", but "true" = first come, first served, and waiting can be interrupted. */
    private final ReentrantLock lock = new ReentrantLock(true);
    /** Earliest System.nanoTime() at which the next request may start. Guarded by the lock. */
    private long nextFreeNanos;

    public MinIntervalLimiter(long intervalMillis) {
        this.intervalNanos = Math.max(0, intervalMillis) * 1_000_000L;
        this.nextFreeNanos = System.nanoTime();
    }

    /** Blocks until this caller may send its request; returns the System.nanoTime() of that moment. */
    public long await() throws InterruptedException {
        lock.lockInterruptibly();
        try {
            long now = System.nanoTime();
            // nanoTime values may be negative; compare differences, never the raw values.
            while (nextFreeNanos - now > 0) { // a loop, because a sleep can also end a little early
                TimeUnit.NANOSECONDS.sleep(nextFreeNanos - now);
                now = System.nanoTime();
            }
            nextFreeNanos = now + intervalNanos;
            return now;
        } finally {
            lock.unlock();
        }
    }
}
