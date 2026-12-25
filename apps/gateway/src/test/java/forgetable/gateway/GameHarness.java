package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import forge.util.MyRandom;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.forge.GameSeed;
import forgetable.gateway.images.CardImages;
import forgetable.gateway.images.ImageCache;
import forgetable.gateway.images.ImageDownloader;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.images.MinIntervalLimiter;
import forgetable.gateway.images.ScryfallUrls;
import forgetable.gateway.images.StandardArt;
import forgetable.gateway.server.GatewayServer;
import forgetable.gateway.server.GatewaySettings;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

/**
 * Shared test setup: Forge, a gateway on a free port, decks, and ONE complete game of a passive
 * bot against the AI through a room. That recording is shared by all test classes in the same JVM,
 * so the vs-AI game is played only once.
 */
final class GameHarness {

    private static Transcript transcript;
    private static Transcript activeTranscript;

    /**
     * The active bot's deck: one-mana creatures with haste, so it attacks in its first turns whatever the
     * shuffle. With red-aggro it sometimes drew only lands and burn and lost without ever attacking.
     */
    private static final String ACTIVE_DECK = "30 Mountain\n30 Raging Goblin\n";

    /** What the client received, in order, plus whether the game ended in time. */
    record Transcript(List<JsonNode> received, boolean finished) {

        List<JsonNode> ofType(String type) {
            return received.stream()
                    .filter(n -> type.equals(n.path("type").asText()))
                    .toList();
        }
    }

    private GameHarness() {}

    /** Settings for tests: same as production defaults, but with the given reconnect grace period. */
    static GatewaySettings settings(int graceSeconds) {
        return settings(graceSeconds, 900);
    }

    /** Like settings(graceSeconds), with the given time for an answer before Forge gets the fallback. */
    static GatewaySettings settings(int graceSeconds, int replyTimeoutSeconds) {
        return GatewaySettings.fromConfig().with(v -> {
            v.allowedOrigins = List.of(TestClient.ORIGIN);
            v.rateLimitPerSecond = 200;
            v.rateLimitBurst = 400;
            v.replyTimeoutSeconds = replyTimeoutSeconds;
            v.reconnectGraceSeconds = graceSeconds;
            v.aiDeckPath = Path.of("../../decks/backup/green-stompy.txt")
                    .toAbsolutePath()
                    .normalize();
            v.webDir = Path.of("no-web-dir");
        });
    }

    /**
     * Card images as in production (Forge's image keys -> Scryfall URLs), but the downloader never
     * touches the network: tests and CI must not depend on Scryfall. Shared so tests can look up
     * which URL an imageKey in a transcript stands for.
     */
    static final ImageRegistry IMAGES = new ImageRegistry(ScryfallUrls::forForgeKey, StandardArt::keyFor);

    static GatewayServer startServer(GatewaySettings settings) {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        awaitOldGamesQuiet();
        GameSeed.apply(TestSeed.VALUE);
        ImageDownloader offline = url -> {
            throw new IOException("no network in tests: " + url);
        };
        ImageCache cache = new ImageCache(
                Path.of("target", "test-image-cache"), IMAGES, new MinIntervalLimiter(0), offline, 60_000);
        return new GatewayServer(settings, new CardImages(IMAGES, cache));
    }

    /**
     * A test may end in the middle of a game; its AI then plays on until it needs the bot again, and would
     * take random numbers away from the next game (one generator per JVM). Waits until no number has been
     * drawn for 300 ms, at most 5 s.
     */
    private static void awaitOldGamesQuiet() {
        long start = MyRandom.callCount();
        long last = start;
        long quietSince = System.nanoTime();
        long giveUp = quietSince + Duration.ofSeconds(5).toNanos();
        while (start > 0 && System.nanoTime() - quietSince < 300_000_000L && System.nanoTime() < giveUp) {
            try {
                Thread.sleep(20);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
            if (MyRandom.callCount() != last) {
                last = MyRandom.callCount();
                quietSince = System.nanoTime();
            }
        }
        if (last != start) {
            System.err.println("OLD GAME drew " + (last - start) + " random numbers after its test had ended");
        }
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
            bot.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    null,
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", active ? ACTIVE_DECK : deck("backup/red-aggro.txt"));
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
