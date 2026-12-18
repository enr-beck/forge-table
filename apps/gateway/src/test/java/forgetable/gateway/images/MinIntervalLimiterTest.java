package forgetable.gateway.images;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import org.junit.jupiter.api.Test;

class MinIntervalLimiterTest {

    @Test
    void keepsTheIntervalBetweenCallsFromOneThread() throws Exception {
        MinIntervalLimiter limiter = new MinIntervalLimiter(40);
        long start = System.nanoTime();
        for (int i = 0; i < 4; i++) {
            limiter.await();
        }
        long elapsedMs = (System.nanoTime() - start) / 1_000_000;
        // First call is free, the next three wait 40 ms each.
        assertTrue(elapsedMs >= 115, "elapsed " + elapsedMs + " ms");
    }

    @Test
    void keepsTheIntervalAcrossThreads() throws Exception {
        MinIntervalLimiter limiter = new MinIntervalLimiter(30);
        List<Long> times = Collections.synchronizedList(new ArrayList<>());
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            Thread t = new Thread(() -> {
                try {
                    // The limiter's own time: a clock read here could run late when the machine is busy.
                    times.add(limiter.await());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) {
            t.join();
        }
        assertEquals(5, times.size());
        List<Long> sorted = new ArrayList<>(times);
        Collections.sort(sorted);
        for (int i = 1; i < sorted.size(); i++) {
            long gapNanos = sorted.get(i) - sorted.get(i - 1);
            assertTrue(gapNanos >= 30_000_000L, "gap " + i + " was " + gapNanos + " ns: " + sorted);
        }
    }

    @Test
    void zeroIntervalDoesNotWait() throws Exception {
        MinIntervalLimiter limiter = new MinIntervalLimiter(0);
        long start = System.nanoTime();
        for (int i = 0; i < 100; i++) {
            limiter.await();
        }
        assertTrue((System.nanoTime() - start) / 1_000_000 < 50);
    }
}
