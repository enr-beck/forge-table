package forgetable.gateway.images;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Fetches card images from Scryfall with Java's built-in HTTP client (java.net.http.HttpClient,
 * part of the JDK since Java 11, so no extra library). Sends the descriptive User-Agent and the
 * Accept header Scryfall asks for and follows the API's redirect to its image CDN (cards.scryfall.io).
 *
 * Only Scryfall URLs are accepted: anything else is refused before a connection is opened.
 */
public final class ScryfallDownloader implements ImageDownloader {

    static final String ALLOWED_PREFIX = "https://api.scryfall.com/";

    private final HttpClient client;
    private final Duration timeout;
    private final int maxBytes;
    private final String userAgent;

    public ScryfallDownloader(int timeoutSeconds, int maxBytes, String version) {
        this.timeout = Duration.ofSeconds(timeoutSeconds);
        this.maxBytes = maxBytes;
        this.userAgent = "forge-table/" + version;
        // One client for all downloads: it keeps connections open and is safe to share between threads.
        this.client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL) // https -> https only, never to http
                .connectTimeout(timeout)
                .build();
    }

    @Override
    public byte[] download(String url) throws IOException, InterruptedException {
        if (url == null || !url.startsWith(ALLOWED_PREFIX)) {
            throw new IOException("Not a Scryfall API URL: " + url);
        }
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(timeout)
                .header("User-Agent", userAgent)
                .header("Accept", "image/jpeg,image/png;q=0.9,*/*;q=0.5")
                .GET()
                .build();
        HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        // try-with-resources: the stream is closed at the end of the block, also on an exception.
        try (InputStream body = response.body()) {
            if (response.statusCode() != 200) {
                throw new IOException("HTTP " + response.statusCode() + " for " + url);
            }
            byte[] bytes = body.readNBytes(maxBytes + 1);
            if (bytes.length > maxBytes) {
                throw new IOException("Image larger than " + maxBytes + " bytes (FT_IMAGE_MAX_BYTES): " + url);
            }
            return bytes;
        }
    }
}
