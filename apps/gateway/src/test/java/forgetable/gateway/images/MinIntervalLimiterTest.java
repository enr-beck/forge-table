package forgetable.gateway.images;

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
                    limiter.await();
                    times.add(System.nanoTime());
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
        List<Long> sorted = new ArrayList<>(times);
        Collections.sort(sorted);
        for (int i = 1; i < sorted.size(); i++) {
            long gapMs = (sorted.get(i) - sorted.get(i - 1)) / 1_000_000;
            // Sleeping can wake a little early relative to the recorded time; allow 5 ms.
            assertTrue(gapMs >= 25, "gap " + i + " was " + gapMs + " ms: " + sorted);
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
