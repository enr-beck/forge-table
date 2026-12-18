package forgetable.gateway;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;

import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.server.GatewayServer;
import forgetable.gateway.server.GatewaySettings;

/**
 * Shared test setup: Forge, a gateway on a free port, decks, and ONE complete game of a passive
 * bot against the AI through a room. That recording is shared by all test classes in the same JVM,
 * so the vs-AI game is played only once.
 */
final class GameHarness {

    private static Transcript transcript;
    private static Transcript activeTranscript;

    /** What the client received, in order, plus whether the game ended in time. */
    record Transcript(List<JsonNode> received, boolean finished) {

        List<JsonNode> ofType(String type) {
            return received.stream().filter(n -> type.equals(n.path("type").asText())).toList();
        }
    }

    private GameHarness() {
    }

    /** Settings for tests: same as production defaults, but with the given reconnect grace period. */
    static GatewaySettings settings(int graceSeconds) {
        return new GatewaySettings(List.of(TestClient.ORIGIN), 65536, 200, 400, 45, 900, graceSeconds,
                20, 1800, 300, Path.of("../../decks/green-stompy.txt").toAbsolutePath().normalize(),
                Path.of("no-web-dir"));
    }

    static GatewayServer startServer(GatewaySettings settings) {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        return new GatewayServer(settings);
    }

    static String deck(String file) throws Exception {
        return Files.readString(Path.of("../../decks/" + file));
    }

    static Duration timeout() {
        return Duration.ofSeconds(240);
    }

    static synchronized Transcript playVsAi() throws Exception {
        if (transcript == null) {
            transcript = playVsAiOnce(false);
        }
        return transcript;
    }

    /** Like playVsAi, but the bot plays lands and spells, pays with Auto and attacks (TestClient.playCards). */
    static synchronized Transcript playVsAiActive() throws Exception {
        if (activeTranscript == null) {
            try {
                activeTranscript = playVsAiOnce(true);
            } catch (Exception e) {
                // Record the failure once instead of replaying a long game in every test that asks.
                e.printStackTrace();
                activeTranscript = new Transcript(List.of(), false);
            }
        }
        return activeTranscript;
    }

    private static Transcript playVsAiOnce(boolean active) throws Exception {
        GatewayServer server = startServer(settings(120));
        int port = server.start("127.0.0.1", 0);
        try {
            TestClient bot = TestClient.connect(port);
            bot.msg("type", "createRoom", "playerName", "Bot", "opponent", "ai", "aiDeck", null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", deck("red-aggro.txt"));
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.autoPlay = true;
            bot.playCards = active;
            bot.msg("type", "setReady", "ready", true);
            if (active) {
                // A click on a stack item that does not exist must be refused, not reach Forge.
                // Sent while a prompt is open: without one the gateway drops every click silently.
                bot.await("buttons", m -> m.path("okEnabled").asBoolean(), Duration.ofSeconds(30));
                bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectStackItem\",\"stackId\":999999}}");
            }
            boolean finished;
            try {
                bot.await("gameOver", m -> true, timeout());
                finished = true;
            } catch (AssertionError e) {
                finished = false;
            }
            System.err.println("MAXGAP " + (active ? "active" : "passive") + " " + bot.maxGapNanos / 1_000_000 + " ms");
            try {
                bot.close();
            } catch (Exception e) {
                System.err.println("closing the test client failed: " + e);
            }
            synchronized (bot.received) {
                return new Transcript(List.copyOf(bot.received), finished);
            }
        } finally {
            server.stop();
        }
    }
}
