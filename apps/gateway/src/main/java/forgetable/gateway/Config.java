package forgetable.gateway;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * All operational limits and paths, read from environment variables (prefix FT_).
 * Defaults live here and in .env.example only.
 */
public final class Config {

    private Config() {
    }

    /** Forge's forge-gui directory (contains res/). Relative paths resolve against the working directory. */
    public static Path forgeAssetsDir() {
        return Path.of(env("FT_FORGE_ASSETS_DIR", "../../vendor/forge/forge-gui")).toAbsolutePath().normalize();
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
        for (String s : env("FT_ALLOWED_ORIGINS", "http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173").split(",")) {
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

    /** How long the game waits for an answer to a question before using the fallback answer. */
    public static int replyTimeoutSeconds() {
        return intEnv("FT_REPLY_TIMEOUT_SECONDS", 900);
    }

    /** Deck for the AI when the client sends none. */
    public static Path aiDeckPath() {
        return Path.of(env("FT_AI_DECK", "../../decks/green-stompy.txt")).toAbsolutePath().normalize();
    }

    static String env(String name, String fallback) {
        String value = System.getenv(name);
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    static int intEnv(String name, int fallback) {
        String value = env(name, null);
        if (value == null) {
            return fallback;
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Environment variable " + name + " must be an integer, got: " + value, e);
        }
    }
}
