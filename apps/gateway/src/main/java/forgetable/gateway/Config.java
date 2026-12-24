package forgetable.gateway;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * All operational limits and paths, read from environment variables (prefix FT_).
 * Defaults live here and in .env.example only.
 */
public final class Config {

    private Config() {}

    /** Forge's forge-gui directory (contains res/). Relative paths resolve against the working directory. */
    public static Path forgeAssetsDir() {
        return Path.of(env("FT_FORGE_ASSETS_DIR", "../../vendor/forge/forge-gui"))
                .toAbsolutePath()
                .normalize();
    }

    /** Hard limit for one simulated game before it is called a draw. */
    public static int simTimeoutSeconds() {
        return intEnv("FT_SIM_TIMEOUT_SECONDS", 300);
    }

    /** Network interface the gateway listens on. Default: only this machine. */
    public static String host() {
        return env("FT_HOST", "127.0.0.1");
    }

    public static int port() {
        return intEnv("FT_PORT", 8080);
    }

    /** Browser origins allowed to open a WebSocket (comma-separated). */
    public static List<String> allowedOrigins() {
        List<String> out = new ArrayList<>();
        for (String s : env("FT_ALLOWED_ORIGINS", "http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173")
                .split(",")) {
            if (!s.isBlank()) {
                out.add(s.trim());
            }
        }
        return out;
    }

    /** Largest accepted client message in bytes (deck lists are the biggest). */
    public static int maxMessageBytes() {
        return intEnv("FT_MAX_MESSAGE_BYTES", 65536);
    }

    /**
     * Most bytes that may wait to be sent to one browser. With more, its connection is closed and the browser
     * connects again. Room for several states of a huge board and the list of precon decks (about 300 KB).
     */
    public static int maxSendQueueBytes() {
        return positiveIntEnv("FT_MAX_SEND_QUEUE_BYTES", 4000000);
    }

    /** How long the game waits for an answer to a question before using the fallback answer. */
    public static int replyTimeoutSeconds() {
        return intEnv("FT_REPLY_TIMEOUT_SECONDS", 900);
    }

    /** Deck for the AI when the client sends none. */
    public static Path aiDeckPath() {
        return Path.of(env("FT_AI_DECK", "../../decks/mono-green-hydra-landfall.txt"))
                .toAbsolutePath()
                .normalize();
    }

    /**
     * Built web client (output of npm run build -w @forge-table/web), served at /.
     * Relative paths resolve against the working directory (apps/gateway).
     */
    public static Path webDir() {
        return Path.of(env("FT_WEB_DIR", "../web/dist")).toAbsolutePath().normalize();
    }

    /**
     * For tests and visual checks only: every game starts from this Forge game-state file (the format of
     * Forge's puzzles: life, hand, battlefield, ... per player) instead of shuffled decks. Empty = normal games.
     */
    public static Path startState() {
        String file = env("FT_START_STATE", "");
        return file.isBlank() ? null : Path.of(file).toAbsolutePath().normalize();
    }

    /**
     * Manual tests (phase 059, set by dev.sh --scenario): the web client starts the FT_START_STATE file against the AI
     * as soon as it connects and shows the guide from the file's comment lines at the table. Off for screenshots and
     * tests, which start their rooms themselves.
     */
    public static boolean scenarioGuide() {
        return Boolean.parseBoolean(env("FT_SCENARIO_GUIDE", "false"));
    }

    /**
     * Manual tests (phase 066, set by dev.sh --scenarios): the web client offers the two-player start-state files of
     * this folder in a list and starts the one chosen. Empty = no list; leave it empty when hosting for friends.
     */
    public static Path scenarioDir() {
        String dir = env("FT_SCENARIO_DIR", "");
        return dir.isBlank() ? null : Path.of(dir).toAbsolutePath().normalize();
    }

    // ------------------------------------------------------------------ rooms (phase 005)

    /** How long a disconnected player's seat is kept during a game before Forge concedes for them. */
    public static int reconnectGraceSeconds() {
        return positiveIntEnv("FT_RECONNECT_GRACE_SECONDS", 120);
    }

    /** Messages per second one connection may send on average (token bucket refill rate). */
    public static int rateLimitPerSecond() {
        return positiveIntEnv("FT_RATE_LIMIT_PER_SECOND", 20);
    }

    /** Messages one connection may send in a short burst (token bucket size). */
    public static int rateLimitBurst() {
        return positiveIntEnv("FT_RATE_LIMIT_BURST", 40);
    }

    /** A connection that sends nothing (not even a ping) for this long is closed. */
    public static int heartbeatTimeoutSeconds() {
        return positiveIntEnv("FT_HEARTBEAT_TIMEOUT_SECONDS", 45);
    }

    /** Most rooms that may exist at the same time (lobby, playing or finished). */
    public static int maxRooms() {
        return positiveIntEnv("FT_MAX_ROOMS", 20);
    }

    /** Most people watching one room at the same time (phase 051). */
    public static int maxSpectators() {
        return positiveIntEnv("FT_MAX_SPECTATORS", 4);
    }

    /** A room still in the lobby without any message for this long is removed. */
    public static int roomIdleTimeoutSeconds() {
        return positiveIntEnv("FT_ROOM_IDLE_TIMEOUT_SECONDS", 1800);
    }

    /** A finished room is removed this long after the game ended. */
    public static int roomFinishedTtlSeconds() {
        return positiveIntEnv("FT_ROOM_FINISHED_TTL_SECONDS", 300);
    }

    // ------------------------------------------------------------------ tips (phase 020)

    /** How long Forge's AI may think about a tip, in milliseconds. The game waits meanwhile. */
    public static int tipTimeoutMs() {
        return positiveIntEnv("FT_TIP_TIMEOUT_MS", 2000);
    }

    // ------------------------------------------------------------------ game thread

    /**
     * How long a concede or "next game" waits for Forge's game thread to stand still (waiting for a player)
     * before it goes ahead anyway. Normally it waits well under a second; the limit only matters if the
     * game thread never waits again (e.g. after a crash in Forge).
     */
    public static int gameThreadWaitSeconds() {
        return positiveIntEnv("FT_GAME_THREAD_WAIT_SECONDS", 10);
    }

    /**
     * Most permanents one player may have; with more the game ends in a draw. Tokens that double each other
     * (Doubling Season) otherwise grow until Forge never finishes an effect and the memory of all games is full.
     */
    public static int maxPermanents() {
        return positiveIntEnv("FT_MAX_PERMANENTS", 500);
    }

    /**
     * Most counters of one kind on one card; with more the game ends in a draw. Forge runs the triggers once per
     * counter added, so 27 Doubling Seasons doubling one +1/+1 counter (134 million) keep it busy for hours.
     */
    public static int maxCounters() {
        return positiveIntEnv("FT_MAX_COUNTERS", 1_000_000);
    }

    // ------------------------------------------------------------------ card images (phase 009)

    /** Card images from Scryfall through the gateway. false = clients get imageKey null and show text. */
    public static boolean imagesEnabled() {
        return boolEnv("FT_IMAGES_ENABLED", true);
    }

    /**
     * Where downloaded card images are kept, outside the repository. A leading "~" stands for the
     * user's home directory (also on Windows); relative paths resolve against the working directory.
     */
    public static Path imageCacheDir() {
        return homePath(env("FT_IMAGE_CACHE_DIR", "~/.forge-table/image-cache"));
    }

    /** Least time between two requests to Scryfall (Scryfall asks for 50–100 ms). */
    public static int scryfallMinIntervalMs() {
        return positiveIntEnv("FT_SCRYFALL_MIN_INTERVAL_MS", 100);
    }

    /** Timeout for connecting to Scryfall and for one image download. */
    public static int imageTimeoutSeconds() {
        return positiveIntEnv("FT_IMAGE_TIMEOUT_SECONDS", 15);
    }

    /** Largest image the gateway accepts from Scryfall (normal-size card images are ~100 KB). */
    public static int imageMaxBytes() {
        return positiveIntEnv("FT_IMAGE_MAX_BYTES", 2000000);
    }

    /** After a failed download, the same image is not tried again for this long. */
    public static int imageRetrySeconds() {
        return positiveIntEnv("FT_IMAGE_RETRY_SECONDS", 600);
    }

    // ------------------------------------------------------------------ booster draft (phase 010)

    /** Set code a new draft starts with (the host can pick another one). */
    public static String draftDefaultSet() {
        return env("FT_DRAFT_DEFAULT_SET", "FDN");
    }

    /** Seats a new draft starts with, 2 to 8 (the host can change it). Seats nobody takes are AI drafters. */
    public static int draftDefaultSeats() {
        int value = intEnv("FT_DRAFT_DEFAULT_SEATS", 8);
        if (value < 2 || value > 8) {
            throw new IllegalArgumentException(
                    "Environment variable FT_DRAFT_DEFAULT_SEATS must be 2 to 8, got: " + value);
        }
        return value;
    }

    /** Seconds per pick before Forge's AI picks for a person; 0 = no pick timer. */
    public static int draftPickTimerSeconds() {
        int value = intEnv("FT_DRAFT_PICK_TIMER_SECONDS", 0);
        if (value < 0) {
            throw new IllegalArgumentException(
                    "Environment variable FT_DRAFT_PICK_TIMER_SECONDS must be 0 or more, got: " + value);
        }
        return value;
    }

    /** Most drafts at the same time (each holds up to 24 packs and up to 7 AI drafters in memory). */
    public static int maxDrafts() {
        return positiveIntEnv("FT_MAX_DRAFTS", 4);
    }

    /** Most cards in a player's own cube list; 360 are enough for a draft with 8 seats, 720 for sealed. */
    public static int maxCubeCards() {
        return positiveIntEnv("FT_MAX_CUBE_CARDS", 2000);
    }

    /** Most draft replays (phase 015) running at the same time; each replays a whole draft with Forge. */
    public static int maxDraftReplays() {
        return positiveIntEnv("FT_MAX_DRAFT_REPLAYS", 2);
    }

    // ------------------------------------------------------------------ deck editor (phase 016)

    /** Most cards one search in the deck editor returns. */
    public static int cardSearchLimit() {
        return positiveIntEnv("FT_CARD_SEARCH_LIMIT", 60);
    }

    /**
     * Most cards in a deck a player sends, main deck, sideboard and commander together. No game rule: Forge makes an
     * object of every card when a game starts, and the memory belongs to all rooms.
     */
    public static int maxDeckCards() {
        return positiveIntEnv("FT_MAX_DECK_CARDS", 1000);
    }

    /** Load decks from links to deck sites (phase 075); the gateway asks those sites. false = switched off. */
    public static boolean deckLinksEnabled() {
        return boolEnv("FT_DECK_LINKS_ENABLED", true);
    }

    /** Most decks being loaded from links at the same time. */
    public static int maxDeckLinks() {
        return positiveIntEnv("FT_MAX_DECK_LINKS", 4);
    }

    /** Ask edhrec.com about commanders Forge has no card suggestions for (phase 083). false = switched off. */
    public static boolean edhrecEnabled() {
        return boolEnv("FT_EDHREC_ENABLED", true);
    }

    /** Where its answers are kept, one file per commander, outside the repository ("~" as in imageCacheDir). */
    public static Path edhrecCacheDir() {
        return homePath(env("FT_EDHREC_CACHE_DIR", "~/.forge-table/edhrec"));
    }

    /** After this many days a commander is asked for again. */
    public static int edhrecCacheDays() {
        return positiveIntEnv("FT_EDHREC_CACHE_DAYS", 30);
    }

    // ------------------------------------------------------------------ profiles (phase 065)

    /** Keep players' settings and decks on this machine under a personal code. false = only in their browsers. */
    public static boolean profilesEnabled() {
        return boolEnv("FT_PROFILES_ENABLED", true);
    }

    /** Where they are kept, one file per player, outside the repository ("~" as in imageCacheDir). */
    public static Path profileDir() {
        return homePath(env("FT_PROFILE_DIR", "~/.forge-table/profiles"));
    }

    /** Most profiles; no new ones are created beyond that. */
    public static int maxProfiles() {
        return positiveIntEnv("FT_MAX_PROFILES", 100);
    }

    /** Largest profile in bytes (a deck with notes is a few thousand). */
    public static int profileMaxBytes() {
        return positiveIntEnv("FT_PROFILE_MAX_BYTES", 2000000);
    }

    // ------------------------------------------------------------------ helpers

    static String env(String name, String fallback) {
        String value = System.getenv(name);
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    /** "true"/"false" (any case); anything else is rejected so that a typo does not go unnoticed. */
    static boolean boolEnv(String name, boolean fallback) {
        String value = env(name, null);
        if (value == null) {
            return fallback;
        }
        if (value.equalsIgnoreCase("true")) {
            return true;
        }
        if (value.equalsIgnoreCase("false")) {
            return false;
        }
        throw new IllegalArgumentException("Environment variable " + name + " must be true or false, got: " + value);
    }

    static Path homePath(String value) {
        if (value.equals("~") || value.startsWith("~/") || value.startsWith("~\\")) {
            value = System.getProperty("user.home") + value.substring(1);
        }
        return Path.of(value).toAbsolutePath().normalize();
    }

    static int intEnv(String name, int fallback) {
        String value = env(name, null);
        if (value == null) {
            return fallback;
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(
                    "Environment variable " + name + " must be an integer, got: " + value, e);
        }
    }

    /** Like intEnv, but 0 or less is rejected: such a limit would block every player at once. */
    static int positiveIntEnv(String name, int fallback) {
        int value = intEnv(name, fallback);
        if (value < 1) {
            throw new IllegalArgumentException("Environment variable " + name + " must be at least 1, got: " + value);
        }
        return value;
    }
}
