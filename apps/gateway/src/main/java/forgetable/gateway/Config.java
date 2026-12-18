package forgetable.gateway;

import java.nio.file.Path;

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
