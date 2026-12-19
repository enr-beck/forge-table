package forgetable.gateway.draft;

import forge.util.MyRandom;
import java.lang.reflect.Field;
import java.util.Random;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

/**
 * Runs a piece of Forge code with a seeded random generator, on this thread and the threads it starts.
 *
 * Forge draws (almost) all randomness from one static generator, {@code forge.util.MyRandom}, shared
 * by every game in the JVM. Swapping it for a seeded one would also hand our seeded numbers to games
 * running on other threads (and theirs to us), so the result would depend on timing. Instead we put a
 * small "router" into MyRandom once: on a thread inside {@link #with} it draws from that thread's
 * seeded generator, on every other thread from the generator Forge had before. Forge stays unmodified.
 *
 * (A ThreadLocal holds one value per thread: each thread sees only what it put there itself. The
 * "inheritable" kind is copied to threads started meanwhile: Forge's AI thinks on a thread of its own.)
 */
public final class SeededRandom {

    /** One call of {@link #with}. A thread that outlives it goes back to Forge's own generator. */
    private static final class Scope {
        final Random random;
        final AtomicLong draws = new AtomicLong();
        volatile boolean open = true;

        Scope(long seed) {
            random = new Random(seed);
        }
    }

    private static final ThreadLocal<Scope> CURRENT = new InheritableThreadLocal<>();
    /** What MyRandom.getRandom() returned right after we installed the router. */
    private static Random installed;

    private SeededRandom() {}

    /** Runs {@code work} so that every MyRandom draw on this thread comes from {@code new Random(seed)}. */
    public static <T> T with(long seed, Supplier<T> work) {
        return with(new Scope(seed), work);
    }

    /**
     * Like {@link #with}, and Forge does not notice the draws either. Forge counts every draw in the JVM
     * and drops a player's undo history when the count has changed ("randomness used"); a question that
     * is not part of the game must not do that, so its draws are taken off the count again.
     */
    public static <T> T unnoticed(long seed, Supplier<T> work) {
        Scope scope = new Scope(seed);
        try {
            return with(scope, work);
        } finally {
            uncount(scope.draws.get());
        }
    }

    private static void uncount(long draws) {
        try {
            // Reflection: reaches a private field by its name. Forge offers no other way to its counter.
            Field calls = MyRandom.class.getDeclaredField("calls");
            calls.setAccessible(true);
            ((AtomicLong) calls.get(null)).addAndGet(-draws);
        } catch (ReflectiveOperationException | RuntimeException e) {
            System.err.println("Forge's count of random draws not corrected, an undo may be lost: " + e);
        }
    }

    private static <T> T with(Scope scope, Supplier<T> work) {
        ensureInstalled();
        Scope previous = CURRENT.get();
        CURRENT.set(scope);
        try {
            return work.get();
        } finally {
            scope.open = false;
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
            Scope scope = CURRENT.get();
            if (scope == null || !scope.open) {
                return fallback.nextInt() >>> (32 - bits);
            }
            scope.draws.incrementAndGet();
            return scope.random.nextInt() >>> (32 - bits);
        }
    }
}
