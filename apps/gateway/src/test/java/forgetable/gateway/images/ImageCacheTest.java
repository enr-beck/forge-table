package forgetable.gateway.images;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Cache hit/miss, failure handling and key checks, with a fake downloader: no network. */
class ImageCacheTest {

    static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0};
    private static final String KEY = "c:Grizzly Bears|M10|1";
    private static final String URL = "https://api.scryfall.com/cards/m10/189/en?format=image&version=normal";

    @TempDir
    Path dir;

    /** Records every URL it is asked for and answers with the next canned result. */
    static final class FakeDownloader implements ImageDownloader {
        final List<String> urls = Collections.synchronizedList(new ArrayList<>());
        volatile byte[] answer = JPEG;
        volatile boolean fail;

        @Override
        public byte[] download(String url) throws IOException {
            urls.add(url);
            if (fail) {
                throw new IOException("HTTP 503 (fake)");
            }
            return answer;
        }
    }

    private final FakeDownloader fake = new FakeDownloader();
    private final ImageRegistry registry = new ImageRegistry(k -> k.equals(KEY) ? URL : null);

    private ImageCache cache(long retryMillis) {
        return new ImageCache(dir, registry, new MinIntervalLimiter(0), fake, retryMillis);
    }

    @Test
    void missDownloadsOnceThenServesFromDisk() throws Exception {
        ImageCache cache = cache(60_000);
        String id = registry.idFor(KEY);

        ImageCache.Image first = cache.get(id);
        assertNotNull(first);
        assertEquals("image/jpeg", first.contentType());
        assertArrayEquals(JPEG, first.bytes());
        assertEquals(List.of(URL), fake.urls);
        assertTrue(Files.exists(dir.resolve(id + ".img")));

        ImageCache.Image second = cache.get(id);
        assertArrayEquals(JPEG, second.bytes());
        assertEquals(1, fake.urls.size(), "hit must not download again");
    }

    @Test
    void diskCacheSurvivesARestart() throws Exception {
        String id = registry.idFor(KEY);
        cache(60_000).get(id);
        // New registry = gateway restarted, nobody has handed out the id yet: still served from disk.
        ImageCache afterRestart =
                new ImageCache(dir, new ImageRegistry(k -> null), new MinIntervalLimiter(0), fake, 60_000);
        assertNotNull(afterRestart.get(id));
        assertEquals(1, fake.urls.size());
    }

    @Test
    void pngIsRecognised() throws Exception {
        fake.answer = PNG;
        assertEquals("image/png", cache(60_000).get(registry.idFor(KEY)).contentType());
    }

    @Test
    void unknownAndMaliciousIdsNeverDownload() throws Exception {
        ImageCache cache = cache(60_000);
        Files.writeString(dir.getParent().resolve("secret.img"), "secret");
        for (String bad : new String[] {
            null,
            "",
            "../secret",
            "..%2Fsecret",
            "x".repeat(32),
            ImageRegistry.idOf("c:Never handed out|M10|1"),
            "https://example.org/evil.jpg"
        }) {
            assertNull(cache.get(bad), String.valueOf(bad));
        }
        assertTrue(fake.urls.isEmpty(), "nothing may be fetched: " + fake.urls);
    }

    @Test
    void failureIsRememberedUntilTheRetryTime() throws Exception {
        String id = registry.idFor(KEY);
        fake.fail = true;
        ImageCache cache = cache(200);
        assertNull(cache.get(id));
        assertNull(cache.get(id));
        assertEquals(1, fake.urls.size(), "no second attempt within the retry time");

        fake.fail = false;
        Thread.sleep(250);
        assertNotNull(cache.get(id));
        assertEquals(2, fake.urls.size());
    }

    @Test
    void answerThatIsNoImageIsNotStored() throws Exception {
        fake.answer = "<html>error</html>".getBytes();
        String id = registry.idFor(KEY);
        assertNull(cache(60_000).get(id));
        assertTrue(Files.notExists(dir.resolve(id + ".img")));
    }

    @Test
    void concurrentMissesDownloadOnce() throws Exception {
        ImageCache cache = cache(60_000);
        String id = registry.idFor(KEY);
        List<Thread> threads = new ArrayList<>();
        List<ImageCache.Image> results = Collections.synchronizedList(new ArrayList<>());
        for (int i = 0; i < 8; i++) {
            Thread t = new Thread(() -> {
                try {
                    results.add(cache.get(id));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) {
            t.join();
        }
        assertEquals(8, results.size());
        results.forEach(r -> assertNotNull(r));
        assertEquals(1, fake.urls.size());
    }

    @Test
    void scryfallDownloaderRefusesOtherHosts() {
        ScryfallDownloader downloader = new ScryfallDownloader(1, 1000, "test");
        for (String url : new String[] {
            "https://example.org/x.jpg",
            "http://api.scryfall.com/cards/x",
            "file:///etc/passwd",
            "https://api.scryfall.com.evil.org/x",
            null
        }) {
            try {
                downloader.download(url);
                throw new AssertionError("accepted " + url);
            } catch (IOException | InterruptedException expected) {
                // refused before any connection
            }
        }
    }
}
