package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class RateLimiterTest {

    @Test
    void burstThenReject() {
        // 1 token per second refills far slower than this loop runs.
        RateLimiter limiter = new RateLimiter(1, 5);
        for (int i = 0; i < 5; i++) {
            assertTrue(limiter.tryTake(), "message " + i + " within burst");
        }
        assertFalse(limiter.tryTake(), "6th message exceeds the burst");
    }

    @Test
    void penaltyEmptiesTheBucket() {
        RateLimiter limiter = new RateLimiter(1, 5);
        limiter.penalize(5);
        assertFalse(limiter.tryTake());
    }

    @Test
    void refillsOverTime() throws InterruptedException {
        RateLimiter limiter = new RateLimiter(50, 1);
        assertTrue(limiter.tryTake());
        assertFalse(limiter.tryTake());
        Thread.sleep(100); // 50 per second → about 5 tokens, capped at the burst of 1
        assertTrue(limiter.tryTake());
    }
}
