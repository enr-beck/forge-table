package forgetable.gateway.forge;

import java.util.Random;
import java.util.concurrent.ThreadLocalRandom;

import forge.util.MyRandom;

/**
 * Seed for Forge's random numbers (shuffling, coin flips, AI choices), to repeat a game's starting point.
 * Only for the AI-vs-AI simulator and tests: Forge has one generator per JVM, so in the real server all
 * rooms would share it.
 */
public final class GameSeed {

    private GameSeed() {
    }

    /** The seed given as a system property (-Dname=123), or a random one if it is missing or empty. */
    public static long fromProperty(String name) {
        String value = System.getProperty(name, "").trim();
        if (value.isEmpty()) {
            return ThreadLocalRandom.current().nextInt(1, 1_000_000_000); // short enough to type
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(name + " must be a whole number, not \"" + value + "\"");
        }
    }

    /** Restarts Forge's random numbers from this seed. Call right before a game is set up. */
    public static void apply(long seed) {
        MyRandom.setRandom(new Random(seed));
    }
}
