package forgetable.gateway.deck;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Cards often played with a commander Forge has no data for, from edhrec.com (phase 083). Forge's own data comes from
 * there as well (vendor/forge/forge-gui/tools/edhrec_to_forge.py); this asks for one commander when somebody wants
 * suggestions for it, and keeps the answer in a file for weeks, so the site gets few requests.
 *
 * <p>EDHREC has no official interface: the address and the format are the ones its own pages use and may change. Every
 * failure therefore only means "no data".
 */
public final class Edhrec {

    /** Loads the text behind an address. An interface so that tests can answer without the network. */
    interface Loader {
        String load(String url) throws IOException, InterruptedException;
    }

    /** page = the address of the commander's page, to name the source; cards = Forge's card name -> weight. */
    public record Page(String page, Map<String, Integer> cards) {}

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Duration TIMEOUT = Duration.ofSeconds(10);
    /** A page has a few hundred kilobytes. */
    private static final int MAX_BYTES = 10_000_000;
    /** After a failure the same commander is not asked for again for this long. */
    private static final Duration RETRY_AFTER = Duration.ofHours(1);

    private final Path cacheDir;
    private final Duration keep;
    private final Loader loader;
    private final Map<String, Page> loaded = new HashMap<>();
    private final Map<String, Instant> failed = new HashMap<>();

    Edhrec(Path cacheDir, Duration keep, Loader loader) {
        this.cacheDir = cacheDir;
        this.keep = keep;
        this.loader = loader;
    }

    /** The real site. version = ours, for the User-Agent. */
    public static Edhrec website(Path cacheDir, int keepDays, String version) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
        return new Edhrec(cacheDir, Duration.ofDays(keepDays), url -> get(client, url, version));
    }

    /** What is played with this commander, or null. commander = Forge's name of a commander. */
    synchronized Page cardsFor(String commander) {
        String slug = slug(commander);
        Page known = loaded.get(slug);
        if (known != null) {
            return known;
        }
        String page = "https://edhrec.com/commanders/" + slug;
        Path file = cacheDir.resolve(slug + ".json");
        Map<String, Integer> cards = isFresh(file) ? read(file) : null;
        Instant lastFailure = failed.get(slug);
        if (cards == null
                && (lastFailure == null || lastFailure.plus(RETRY_AFTER).isBefore(Instant.now()))) {
            try {
                cards = parse(loader.load("https://json.edhrec.com/pages/commanders/" + slug + ".json"));
                save(file, cards);
            } catch (IOException e) {
                failed.put(slug, Instant.now());
                System.out.println("EDHREC has no data for " + commander + ": " + e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        if (cards == null) {
            Map<String, Integer> old = read(file); // better than nothing, but the site is asked again later
            return old == null ? null : new Page(page, old);
        }
        Page result = new Page(page, cards);
        loaded.put(slug, result);
        return result;
    }

    /**
     * The commander's name in EDHREC's addresses: "Yuriko, the Tiger's Shadow" -> "yuriko-the-tigers-shadow". Only a-z,
     * 0-9 and "-" are left, so the name can neither lead to another address nor to a file outside the folder.
     */
    static String slug(String name) {
        // NFKD splits "é" into "e" and the accent, which the next step then drops.
        String plain = Normalizer.normalize(name, Normalizer.Form.NFKD).replaceAll("[\\p{M}'’.]", "");
        return plain.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }

    /**
     * The cards of a page: every "cardlists" in it, wherever it stands, as Forge's own tool reads them. The weight is
     * that tool's too (build_forge_matrix.py, "log"): the share of decks playing the card, more for many decks.
     */
    static Map<String, Integer> parse(String json) throws IOException {
        Map<String, Integer> cards = new LinkedHashMap<>();
        for (JsonNode lists : JSON.readTree(json).findValues("cardlists")) {
            for (JsonNode list : lists) {
                for (JsonNode card : list.path("cardviews")) {
                    double decks = card.path("num_decks")
                            .asDouble(card.path("inclusion").asDouble());
                    double possible = card.path("potential_decks").asDouble();
                    String name = card.path("name").asText();
                    if (decks > 0 && possible > 0 && !name.isEmpty()) {
                        double weight = Math.min(1, decks / possible) * Math.log1p(decks) * 1000;
                        cards.putIfAbsent(DeckLink.forgeName(name), Math.max(1, (int) Math.round(weight)));
                    }
                }
            }
        }
        if (cards.isEmpty()) {
            throw new IOException("no cards in the answer");
        }
        return cards;
    }

    private boolean isFresh(Path file) {
        try {
            return Files.getLastModifiedTime(file).toInstant().plus(keep).isAfter(Instant.now());
        } catch (IOException e) {
            return false; // not there
        }
    }

    private static Map<String, Integer> read(Path file) {
        try {
            return JSON.readValue(file.toFile(), new TypeReference<Map<String, Integer>>() {});
        } catch (IOException e) {
            return null;
        }
    }

    /** A folder that cannot be written only means asking again after the next start. */
    private void save(Path file, Map<String, Integer> cards) {
        try {
            Files.createDirectories(cacheDir);
            JSON.writeValue(file.toFile(), cards);
        } catch (IOException e) {
            System.out.println("Cannot keep EDHREC's data in " + file + ": " + e.getMessage());
        }
    }

    private static String get(HttpClient client, String url, String version) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(TIMEOUT)
                .header("User-Agent", "forge-table/" + version)
                .header("Accept", "application/json")
                .build();
        HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        try (InputStream body = response.body()) {
            if (response.statusCode() != 200) {
                throw new IOException("HTTP " + response.statusCode());
            }
            byte[] bytes = body.readNBytes(MAX_BYTES + 1);
            if (bytes.length > MAX_BYTES) {
                throw new IOException("the answer is too large");
            }
            return new String(bytes, StandardCharsets.UTF_8);
        }
    }
}
