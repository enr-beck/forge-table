package forgetable.gateway;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Downloads from other sites with Java's built-in HTTP client (java.net.http.HttpClient, part of the JDK since Java 11,
 * so no extra library): with our User-Agent, a time limit and a size limit. Which addresses are allowed is up to the
 * caller.
 */
public final class HttpDownload {

    private final HttpClient client;
    private final Duration timeout;
    private final int maxBytes;
    private final String limitName;
    private final String userAgent;

    /**
     * redirects: NORMAL follows them, but never from https to http; NEVER treats them as an error. limitName: how the
     * error message names the size limit. version = ours, for the User-Agent.
     */
    public HttpDownload(
            HttpClient.Redirect redirects, Duration timeout, int maxBytes, String limitName, String version) {
        this.timeout = timeout;
        this.maxBytes = maxBytes;
        this.limitName = limitName;
        this.userAgent = "forge-table/" + version;
        // One client for all downloads: it keeps connections open and is safe to share between threads.
        this.client = HttpClient.newBuilder()
                .followRedirects(redirects)
                .connectTimeout(timeout)
                .build();
    }

    /** The answer's bytes. accept = the Accept header, the kinds of content wanted. Fails for any status but 200. */
    public byte[] get(String url, String accept) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(timeout)
                .header("User-Agent", userAgent)
                .header("Accept", accept)
                .build();
        HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        // try-with-resources: the stream is closed at the end of the block, also on an exception.
        try (InputStream body = response.body()) {
            if (response.statusCode() != 200) {
                throw new IOException("HTTP " + response.statusCode() + " for " + url);
            }
            byte[] bytes = body.readNBytes(maxBytes + 1);
            if (bytes.length > maxBytes) {
                throw new IOException("Answer larger than " + maxBytes + " bytes (" + limitName + "): " + url);
            }
            return bytes;
        }
    }
}
