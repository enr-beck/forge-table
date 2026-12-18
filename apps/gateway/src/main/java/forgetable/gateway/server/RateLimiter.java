package forgetable.gateway.server;

/**
 * Token bucket for one connection: the bucket holds up to {@code burst} tokens and refills at
 * {@code perSecond} tokens per second. Each message takes one token; when the bucket is empty
 * the message is rejected. A penalty can push the bucket below zero (used for wrong room codes,
 * so guessing codes gets slow quickly).
 */
final class RateLimiter {

    private final double perSecond;
    private final double burst;
    private double tokens;
    private long lastNanos;

    RateLimiter(int perSecond, int burst) {
        this.perSecond = perSecond;
        this.burst = burst;
        this.tokens = burst;
        this.lastNanos = System.nanoTime();
    }

    /** Takes one token if available. */
    synchronized boolean tryTake() {
        refill();
        if (tokens >= 1) {
            tokens -= 1;
            return true;
        }
        return false;
    }

    /** Removes extra tokens, possibly going negative. */
    synchronized void penalize(int extra) {
        refill();
        tokens -= extra;
    }

    private void refill() {
        long now = System.nanoTime();
        tokens = Math.min(burst, tokens + (now - lastNanos) / 1_000_000_000.0 * perSecond);
        lastNanos = now;
    }
}
