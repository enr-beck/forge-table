package forgetable.gateway.draft;

import java.util.Random;
import java.util.function.Supplier;

import forge.util.MyRandom;

/**
 * Runs a piece of Forge code with a seeded random generator, on this thread only.
 *
 * Forge draws (almost) all randomness from one static generator, {@code forge.util.MyRandom}, shared
 * by every game in the JVM. Swapping it for a seeded one would also hand our seeded numbers to games
 * running on other threads (and theirs to us), so the result would depend on timing. Instead we put a
 * small "router" into MyRandom once: on a thread inside {@link #with} it draws from that thread's
 * seeded generator, on every other thread from the generator Forge had before. Forge stays unmodified.
 *
 * (A ThreadLocal holds one value per thread: each thread sees only what it put there itself.)
 */
public final class SeededRandom {

    private static final ThreadLocal<Random> CURRENT = new ThreadLocal<>();
    /** What MyRandom.getRandom() returned right after we installed the router. */
    private static Random installed;

    private SeededRandom() {
    }

    /** Runs {@code work} so that every MyRandom draw on this thread comes from {@code new Random(seed)}. */
    public static <T> T with(long seed, Supplier<T> work) {
        ensureInstalled();
        Random previous = CURRENT.get();
        CURRENT.set(new Random(seed));
        try {
            return work.get();
        } finally {
            if (previous == null) {
                CURRENT.remove();
            } else {
                CURRENT.set(previous);
            }
        }
    }

    /**
     * Puts the router into MyRandom unless it is still there. Forge's simulation AI swaps MyRandom
     * for a moment and puts the old one back; anything that replaces it for good gets wrapped again.
     */
    private static synchronized void ensureInstalled() {
        Random current = MyRandom.getRandom();
        if (current != installed) {
            MyRandom.setRandom(new Router(current));
            installed = MyRandom.getRandom();
        }
    }

    /** Draws from the thread's seeded generator if there is one, otherwise from Forge's own. */
    private static final class Router extends Random {
        private final Random fallback;

        Router(Random fallback) {
            this.fallback = fallback;
        }

        // Every method of java.util.Random (nextInt(bound), nextDouble, shuffle, ...) is built on next(bits).
        @Override
        protected int next(int bits) {
            Random seeded = CURRENT.get();
            int value = seeded != null ? seeded.nextInt() : fallback.nextInt();
            return value >>> (32 - bits);
        }
    }
}
