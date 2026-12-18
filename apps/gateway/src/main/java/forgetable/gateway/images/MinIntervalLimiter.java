package forgetable.gateway.images;

/**
 * Keeps at least a minimum time between two outgoing requests, across all threads.
 * Scryfall asks for 50–100 ms between API calls (about 10 per second at most).
 *
 * How it works: every caller reserves the next free time slot inside a short synchronized block
 * (only one thread at a time may run code that is synchronized on the same object), then sleeps
 * until its slot outside that block, so waiting callers do not block each other's reservations.
 */
public final class MinIntervalLimiter {

    private final long intervalNanos;
    /** Earliest System.nanoTime() at which the next request may start. Guarded by "this". */
    private long nextFreeNanos;

    public MinIntervalLimiter(long intervalMillis) {
        this.intervalNanos = Math.max(0, intervalMillis) * 1_000_000L;
        this.nextFreeNanos = System.nanoTime();
    }

    /** Blocks until this caller may send its request. */
    public void await() throws InterruptedException {
        long waitNanos;
        synchronized (this) {
            long now = System.nanoTime();
            // nanoTime values may be negative; compare differences, never the raw values.
            long start = nextFreeNanos - now > 0 ? nextFreeNanos : now;
            nextFreeNanos = start + intervalNanos;
            waitNanos = start - now;
        }
        if (waitNanos > 0) {
            Thread.sleep(waitNanos / 1_000_000L, (int) (waitNanos % 1_000_000L));
        }
    }
}
