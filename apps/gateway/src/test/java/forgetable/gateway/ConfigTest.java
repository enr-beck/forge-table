package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * Defaults live in exactly two places: Config.java and .env.example (CLAUDE.md, section 3).
 * This test reads both as text and checks they list the same settings with the same defaults.
 */
class ConfigTest {

    /** Maven runs tests with apps/gateway as working directory. */
    private static final Path REPO = Path.of("../..");

    @Test
    void envExampleMatchesConfigDefaults() throws Exception {
        String java = Files.readString(Path.of("src/main/java/forgetable/gateway/Config.java"));
        Map<String, String> fromJava = new TreeMap<>();
        // Matches env("FT_X", "default"), intEnv("FT_X", 300), positiveIntEnv("FT_X", 20) and boolEnv("FT_X", true).
        Matcher m = Pattern.compile("(?:env|intEnv|positiveIntEnv|boolEnv)\\(\"(FT_\\w+)\",\\s*\"?([^\")]*)\"?\\)")
                .matcher(java);
        while (m.find()) {
            fromJava.put(m.group(1), m.group(2));
        }

        Map<String, String> fromExample = new TreeMap<>();
        for (String line : Files.readAllLines(REPO.resolve(".env.example"))) {
            if (line.startsWith("FT_")) {
                int eq = line.indexOf('=');
                fromExample.put(line.substring(0, eq), line.substring(eq + 1));
            }
        }

        assertEquals(fromJava, fromExample);
    }

    @Test
    void positiveIntRejectsZero() {
        // No FT_ variable is set in tests, so the fallback is checked.
        assertThrows(IllegalArgumentException.class, () -> Config.positiveIntEnv("FT_TEST_NOT_SET", 0));
        assertEquals(5, Config.positiveIntEnv("FT_TEST_NOT_SET", 5));
    }

    @Test
    void boolFallbackAndHomePath() {
        assertEquals(true, Config.boolEnv("FT_TEST_NOT_SET", true));
        assertEquals(false, Config.boolEnv("FT_TEST_NOT_SET", false));
        Path home = Path.of(System.getProperty("user.home")).toAbsolutePath().normalize();
        assertEquals(
                home.resolve(".forge-table").resolve("image-cache"), Config.homePath("~/.forge-table/image-cache"));
        assertEquals(Path.of("/tmp/x").toAbsolutePath().normalize(), Config.homePath("/tmp/x"));
    }
}
