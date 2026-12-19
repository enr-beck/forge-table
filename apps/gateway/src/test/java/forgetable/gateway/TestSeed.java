package forgetable.gateway;

import forgetable.gateway.forge.GameSeed;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.junit.jupiter.api.extension.TestWatcher;

/**
 * The seed of this test run. GameHarness.startServer applies it before every game, so a single test can be
 * repeated without the ones that ran before it.
 *
 * Fixed by default: the game tests need certain cards (a creature to attack with, lands for a blocker), and
 * with some shuffles a bot never draws them and loses first. Such a test then fails although the gateway
 * is fine. To try other shuffles: -Dtest.seed=123, or -Dtest.seed=random; a failure there may be the draw.
 *
 * A TestWatcher is a JUnit extension that is told how each test ended; classes that play games switch it
 * on with @ExtendWith(TestSeed.class) and then print the command for repeating a failed test.
 */
final class TestSeed implements TestWatcher {

    /** Any seed with which the tests get the cards they need. Forge updates may change the shuffles. */
    private static final String DEFAULT = "101";

    static final long VALUE = seed();

    static {
        // Also printed up front: a test JVM that hangs and gets killed reports no failed test.
        System.err.println("TEST SEED " + VALUE);
    }

    private static long seed() {
        String value = System.getProperty("test.seed", "").trim();
        System.setProperty("test.seed", value.isEmpty() ? DEFAULT : value.equals("random") ? "" : value);
        return GameSeed.fromProperty("test.seed"); // empty = random
    }

    @Override
    public void testFailed(ExtensionContext context, Throwable cause) {
        System.err.printf(
                "FAILED with seed %d. Repeat: mvn -q test -Dtest=%s#%s -Dtest.seed=%d%n",
                VALUE,
                context.getRequiredTestClass().getSimpleName(),
                context.getRequiredTestMethod().getName(),
                VALUE);
    }
}
