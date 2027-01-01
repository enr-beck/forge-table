package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/** When the fuzz bot calls a silent game stalled. No game and no gateway: the bot only reads the messages given here. */
class FuzzBotTest {

    private static final Duration STALL = Duration.ofMillis(100);
    private static final Duration LARGE_BOARD_STALL = Duration.ofMillis(600);

    @Test
    void silenceIsAStall() throws Exception {
        FuzzBot.Outcome outcome = playSilentGame("{\"type\":\"room\",\"phase\":\"playing\"}");
        assertEquals("stall", outcome.kind());
        assertTrue(outcome.detail().contains(STALL.toString()), outcome.detail());
    }

    /**
     * After the warning of a huge board Forge may need long for one effect, until BoardGuard ends the game (nightly
     * fuzz run of 2027-01-01: 32 s). The bot waits longer then, but not for good.
     */
    @Test
    void afterTheBoardWarningTheBotWaitsLonger() throws Exception {
        long start = System.nanoTime();
        FuzzBot.Outcome outcome = playSilentGame("{\"type\":\"boardLimit\",\"reached\":false,\"kind\":\"permanents\"}");
        assertEquals("stall", outcome.kind());
        assertTrue(outcome.detail().contains(LARGE_BOARD_STALL.toString()), outcome.detail());
        assertTrue(System.nanoTime() - start >= LARGE_BOARD_STALL.toNanos(), "gave up too early");
    }

    /** One message, then nothing more. */
    private static FuzzBot.Outcome playSilentGame(String message) throws Exception {
        TestClient client = new TestClient();
        client.received.add(TestClient.JSON.readTree(message));
        FuzzSettings settings = new FuzzSettings(
                1,
                0,
                0,
                1,
                null,
                Duration.ofSeconds(20),
                30,
                16,
                150,
                STALL,
                LARGE_BOARD_STALL,
                Duration.ofMillis(10),
                Duration.ofMillis(1500),
                Path.of("target/fuzz"));
        return new FuzzBot(null, client, 1, settings, false).play();
    }
}
