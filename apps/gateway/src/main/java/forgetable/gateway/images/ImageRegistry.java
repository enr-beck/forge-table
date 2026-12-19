package forgetable.gateway.images;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Turns Forge image keys (e.g. "c:Grizzly Bears|M10|1") into the opaque image ids the browser
 * sees as CardState.imageKey, and remembers which Scryfall URL belongs to which id.
 *
 * Only ids registered here (or already cached on disk) are ever fetched, so GET /img/{id} is no
 * open proxy: the browser can only ask for images of cards the gateway itself put into a state.
 *
 * Thread-safe: game threads of several rooms register ids while web requests look them up.
 * (A ConcurrentHashMap is a map that many threads may read and write at the same time.)
 */
public final class ImageRegistry {

    /** An image id: 32 lower-case hex characters. Nothing else may reach the file system. */
    private static final Pattern ID = Pattern.compile("[0-9a-f]{32}");

    private final Function<String, String> resolver;
    /** Forge key -> id; Optional.empty() = Forge knows no Scryfall image for this key (asked once). */
    private final Map<String, Optional<String>> idsByForgeKey = new ConcurrentHashMap<>();

    private final Map<String, String> urlsById = new ConcurrentHashMap<>();

    /**
     * @param resolver Forge image key -> Scryfall URL, or null if there is none
     *                 (production: {@link ScryfallUrls#forForgeKey}; tests: a fake)
     */
    public ImageRegistry(Function<String, String> resolver) {
        this.resolver = resolver;
    }

    /** The image id for this Forge image key, or null if there is no image for it. */
    public String idFor(String forgeKey) {
        if (forgeKey == null || forgeKey.isEmpty()) {
            return null;
        }
        return idsByForgeKey.computeIfAbsent(forgeKey, this::register).orElse(null);
    }

    private Optional<String> register(String forgeKey) {
        String url;
        try {
            url = resolver.apply(forgeKey);
        } catch (RuntimeException e) {
            // A card Forge cannot map (odd edition data, custom card): show text instead of failing the game.
            System.err.println("No image URL for " + forgeKey + ": " + e);
            url = null;
        }
        if (url == null) {
            return Optional.empty();
        }
        String id = idOf(forgeKey);
        urlsById.put(id, url);
        return Optional.of(id);
    }

    /** The Scryfall URL behind an id handed out by {@link #idFor}, or null for any other id. */
    public String urlFor(String id) {
        return isValidId(id) ? urlsById.get(id) : null;
    }

    public static boolean isValidId(String id) {
        return id != null && ID.matcher(id).matches();
    }

    /**
     * Same Forge key = same id, also after a restart, so browsers may cache /img/{id} for good.
     * SHA-256 is a hash function: the same input always gives the same output, and the output
     * reveals nothing beyond what the card's name already does.
     */
    static String idOf(String forgeKey) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(forgeKey.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash).substring(0, 32);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is part of every Java runtime", e);
        }
    }
}
