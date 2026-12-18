package forgetable.gateway;

import org.junit.jupiter.api.extension.ExtensionContext;
import org.junit.jupiter.api.extension.TestWatcher;

import forgetable.gateway.forge.GameSeed;

/**
 * The seed of this test run: -Dtest.seed=…, otherwise random. GameHarness.startServer applies it before
 * every game, so a single test can be repeated without the ones that ran before it.
 *
 * A TestWatcher is a JUnit extension that is told how each test ended; classes that play games switch it
 * on with @ExtendWith(TestSeed.class) and then print the command for repeating a failed test.
 */
final class TestSeed implements TestWatcher {

    static final long VALUE = GameSeed.fromProperty("test.seed");

    static {
        // Also printed up front: a test JVM that hangs and gets killed reports no failed test.
        System.err.println("TEST SEED " + VALUE);
    }

    @Override
    public void testFailed(ExtensionContext context, Throwable cause) {
        System.err.printf("FAILED with seed %d. Repeat: mvn -q test -Dtest=%s#%s -Dtest.seed=%d%n", VALUE,
                context.getRequiredTestClass().getSimpleName(), context.getRequiredTestMethod().getName(), VALUE);
    }
}
