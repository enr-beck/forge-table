package forgetable.gateway.images;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.server.GatewayServer;
import forgetable.gateway.server.GatewaySettings;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** GET /img/{id} on a real gateway (local port, fake downloader: no Scryfall). */
class ImageRouteTest {

    private static final String KEY = "c:Grizzly Bears|M10|1";
    private static final String PROMO = "c:Grizzly Bears|PRM|1";
    private static final String KEY_URL = "https://api.scryfall.com/cards/m10/189/en?format=image&version=normal";
    private static final String PROMO_URL = "https://api.scryfall.com/cards/prm/1/en?format=image&version=normal";

    @TempDir
    Path dir;

    private GatewayServer server;
    private int port;
    private final ImageCacheTest.FakeDownloader fake = new ImageCacheTest.FakeDownloader();
    private final ImageRegistry registry = new ImageRegistry(
            k -> k.equals(KEY) ? KEY_URL : k.equals(PROMO) ? PROMO_URL : null, k -> k.equals(PROMO) ? KEY : k);

    @BeforeEach
    void start() {
        GatewaySettings settings = new GatewaySettings(
                List.of(),
                65536,
                20,
                40,
                45,
                900,
                120,
                20,
                1800,
                300,
                2000,
                10,
                Path.of("no-deck.txt"),
                Path.of("no-web-dir"));
        ImageCache cache = new ImageCache(dir, registry, new MinIntervalLimiter(0), fake, 60_000);
        server = new GatewayServer(settings, new CardImages(registry, cache));
        port = server.start("127.0.0.1", 0);
    }

    @AfterEach
    void stop() {
        server.stop();
    }

    private HttpResponse<byte[]> get(String path) throws Exception {
        HttpClient client = HttpClient.newHttpClient();
        return client.send(
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .build(),
                HttpResponse.BodyHandlers.ofByteArray());
    }

    @Test
    void servesKnownIdsWithLongCaching() throws Exception {
        String id = registry.idFor(KEY);
        HttpResponse<byte[]> res = get("/img/" + id);
        assertEquals(200, res.statusCode());
        assertEquals("image/jpeg", res.headers().firstValue("Content-Type").orElse(""));
        assertTrue(res.headers().firstValue("Cache-Control").orElse("").contains("immutable"));
        assertArrayEquals(ImageCacheTest.JPEG, res.body());
    }

    @Test
    void standardArtServesTheRegularPrinting() throws Exception {
        String promo = registry.idFor(PROMO);
        HttpResponse<byte[]> res = get("/img/" + promo + "?art=standard");
        assertEquals(200, res.statusCode());
        // Kept a day only: which printing is the standard one may change with a gateway or Forge update.
        assertEquals(
                "public, max-age=86400",
                res.headers().firstValue("Cache-Control").orElse(""));
        assertEquals(List.of(KEY_URL), fake.urls, "the regular printing is fetched, not the promo");

        assertEquals(200, get("/img/" + promo).statusCode());
        assertEquals(List.of(KEY_URL, PROMO_URL), fake.urls, "without ?art the promo itself");
    }

    @Test
    void cropArtServesOnlyTheArtwork() throws Exception {
        String bears = registry.idFor(KEY);
        String artUrl = "https://api.scryfall.com/cards/m10/189/en?format=image&version=art_crop";
        HttpResponse<byte[]> res = get("/img/" + bears + "?crop=art");
        assertEquals(200, res.statusCode());
        assertTrue(res.headers().firstValue("Cache-Control").orElse("").contains("immutable"));
        assertEquals(List.of(artUrl), fake.urls);

        assertEquals(200, get("/img/" + bears).statusCode());
        assertEquals(List.of(artUrl, KEY_URL), fake.urls, "the whole card is a file of its own");

        // Together with ?art=standard: the artwork of the regular printing, here cached already.
        String promo = registry.idFor(PROMO);
        assertEquals(200, get("/img/" + promo + "?art=standard&crop=art").statusCode());
        assertEquals(2, fake.urls.size());
    }

    @Test
    void unknownOrMaliciousIdsAreRefused() throws Exception {
        for (String path : new String[] {
            "/img/" + ImageRegistry.idOf("c:Other|M10|1"),
            "/img/" + ImageRegistry.idOf("c:Other|M10|1") + "?art=standard",
            "/img/" + ImageRegistry.idOf("c:Other|M10|1") + "?crop=art",
            "/img/nothex",
            "/img/nothex?crop=art",
            "/img/nothex?art=standard",
            "/img/https:%2F%2Fexample.org%2Fx.jpg"
        }) {
            assertEquals(404, get(path).statusCode(), path);
        }
        // Encoded slashes: Jetty already refuses these as ambiguous (400) before our handler runs.
        int traversal = get("/img/..%2F..%2Fpom.xml").statusCode();
        assertTrue(traversal == 400 || traversal == 404, "path traversal answered " + traversal);
        assertTrue(fake.urls.isEmpty(), "nothing may be fetched: " + fake.urls);
    }
}
