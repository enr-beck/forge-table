package forgetable.gateway.images;

import forgetable.gateway.HttpDownload;
import java.io.IOException;
import java.net.http.HttpClient;
import java.time.Duration;

/**
 * Fetches card images from Scryfall. Sends the descriptive User-Agent (HttpDownload) and the Accept header Scryfall
 * asks for, and follows the API's redirect to its image CDN (cards.scryfall.io).
 *
 * Only Scryfall URLs are accepted: anything else is refused before a connection is opened.
 */
public final class ScryfallDownloader implements ImageDownloader {

    static final String ALLOWED_PREFIX = "https://api.scryfall.com/";

    private final HttpDownload http;

    public ScryfallDownloader(int timeoutSeconds, int maxBytes, String version) {
        this.http = new HttpDownload(
                HttpClient.Redirect.NORMAL,
                Duration.ofSeconds(timeoutSeconds),
                maxBytes,
                "FT_IMAGE_MAX_BYTES",
                version);
    }

    @Override
    public byte[] download(String url) throws IOException, InterruptedException {
        if (url == null || !url.startsWith(ALLOWED_PREFIX)) {
            throw new IOException("Not a Scryfall API URL: " + url);
        }
        return http.get(url, "image/jpeg,image/png;q=0.9,*/*;q=0.5");
    }
}
