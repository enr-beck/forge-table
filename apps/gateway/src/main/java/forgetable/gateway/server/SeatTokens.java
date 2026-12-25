package forgetable.gateway.server;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Which place a session token stands for; one object for the rooms and one for the drafts. P is a "type parameter":
 * whoever creates a SeatTokens says what a place is (RoomRegistry.Place or DraftPlace).
 *
 * Session tokens are 32 random bytes sent to the browser once; only their SHA-256 hash is kept here
 * (CLAUDE.md, section 3), so a memory dump or log never contains a usable token. Safe for several threads.
 */
final class SeatTokens<P> {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final Map<String, P> placesByHash = new ConcurrentHashMap<>();

    static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is part of every Java runtime", e);
        }
    }

    void put(String hash, P place) {
        placesByHash.put(hash, place);
    }

    /** The place this token was issued for; null = unknown, or no longer valid. */
    P find(String token) {
        return token == null ? null : placesByHash.get(hash(token));
    }

    /** The token stops working. hash may be null: the seat had none any more. */
    void forget(String hash) {
        if (hash != null) {
            placesByHash.remove(hash);
        }
    }

    List<String> hashes() {
        return List.copyOf(placesByHash.keySet());
    }
}
