package forgetable.gateway.server;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Locale;
import java.util.stream.Stream;

/**
 * Players' settings and decks on the gateway's disk (phase 065), so that they survive a new address of the page.
 * One JSON file per player, named by the hash of the secret code: the code itself is written nowhere. What is in the
 * data is the web client's business; it is stored and returned unread.
 *
 * "synchronized" methods run one at a time, so two browsers saving at once cannot mix up a file.
 */
final class ProfileStore {

    /** revision counts the saves; a browser must name the one it last saw, so it cannot overwrite a newer one. */
    record Profile(int revision, JsonNode data) {}

    /** saved = false: somebody else saved in between; profile is then what is stored. */
    record SaveResult(boolean saved, Profile profile) {}

    /** No I, L, O, 0 or 1, which are easily mixed up when typing a code. */
    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    /** 31^12 codes, about 59 bits: not guessable over the network. */
    static final int CODE_LENGTH = 12;

    private static final ObjectMapper JSON = new ObjectMapper();

    private final Path dir;
    private final int maxProfiles;
    private final SecureRandom random = new SecureRandom();

    ProfileStore(Path dir, int maxProfiles) {
        this.dir = dir;
        this.maxProfiles = maxProfiles;
    }

    /** Stores a new profile and returns its code, or null if there are already as many as allowed. */
    synchronized String create(JsonNode data) throws IOException {
        Files.createDirectories(dir);
        // try (...) closes the directory listing again, whatever happens inside.
        try (Stream<Path> files = Files.list(dir)) {
            if (files.filter(f -> f.toString().endsWith(".json")).count() >= maxProfiles) {
                return null;
            }
        }
        StringBuilder code = new StringBuilder();
        for (int i = 0; i < CODE_LENGTH; i++) {
            code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        write(file(code.toString()), new Profile(1, data));
        return code.toString();
    }

    /** The profile of this code, or null if there is none. */
    synchronized Profile read(String code) throws IOException {
        Path file = file(code);
        if (!Files.isRegularFile(file)) {
            return null;
        }
        JsonNode stored = JSON.readTree(file.toFile());
        return new Profile(stored.path("revision").asInt(), stored.path("data"));
    }

    /** Replaces the data if revision is still the stored one; null if there is no profile with this code. */
    synchronized SaveResult save(String code, int revision, JsonNode data) throws IOException {
        Profile current = read(code);
        if (current == null) {
            return null;
        }
        if (current.revision() != revision) {
            return new SaveResult(false, current);
        }
        Profile next = new Profile(revision + 1, data);
        write(file(code), next);
        return new SaveResult(true, next);
    }

    /** Written beside the old file first and then swapped in, so a crash half way leaves the old one intact. */
    private void write(Path file, Profile profile) throws IOException {
        ObjectNode content = JSON.createObjectNode();
        content.put("revision", profile.revision());
        content.set("data", profile.data());
        Path temp = dir.resolve(file.getFileName() + ".tmp");
        Files.write(temp, JSON.writeValueAsBytes(content));
        Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    }

    private Path file(String code) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest(code.toUpperCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
            return dir.resolve(HexFormat.of().formatHex(hash) + ".json");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Java has SHA-256
        }
    }
}
