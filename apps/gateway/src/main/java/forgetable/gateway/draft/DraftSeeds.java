package forgetable.gateway.draft;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Locale;

/**
 * The draft seed and the seeds derived from it.
 *
 * One 64-bit seed per draft, written as 16 hex digits (e.g. "3F2A09C1D4E5B677") so people can
 * copy it. Each random purpose (one pack, one AI pick, one AI deck) gets its own seed derived
 * from the draft seed and a label, instead of all of them sharing one generator: then the packs do
 * not depend on how many AI picks happened before, and adding a new random purpose later does not
 * change all existing drafts.
 */
public final class DraftSeeds {

    private static final SecureRandom RANDOM = new SecureRandom();

    private DraftSeeds() {
    }

    public static long random() {
        return RANDOM.nextLong();
    }

    /** 16 upper-case hex digits. */
    public static String format(long seed) {
        return String.format(Locale.ROOT, "%016X", seed);
    }

    /** Parses 1–16 hex digits (case and surrounding spaces ignored); throws IllegalArgumentException otherwise. */
    public static long parse(String text) {
        String t = text == null ? "" : text.strip();
        if (!t.matches("[0-9a-fA-F]{1,16}")) {
            throw new IllegalArgumentException("A seed is 1 to 16 hex digits (0-9, A-F).");
        }
        return Long.parseUnsignedLong(t, 16);
    }

    /** The seed for one purpose, e.g. derive(seed, "pack", round, seat). Same inputs, same result, on every JVM. */
    public static long derive(long seed, String purpose, int... numbers) {
        long h = mix(seed);
        for (byte b : purpose.getBytes(StandardCharsets.UTF_8)) {
            h = mix(h ^ b);
        }
        for (int n : numbers) {
            h = mix(h ^ n);
        }
        return h;
    }

    /** SplitMix64 finaliser: spreads every input bit over the whole result. */
    static long mix(long z) {
        z += 0x9E3779B97F4A7C15L;
        z = (z ^ (z >>> 30)) * 0xBF58476D1CE4E5B9L;
        z = (z ^ (z >>> 27)) * 0x94D049BB133111EBL;
        return z ^ (z >>> 31);
    }
}
