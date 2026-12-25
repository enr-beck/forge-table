package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Against a small web server of the JDK on this machine, so without the network. */
class HttpDownloadTest {

    private final List<String> headers = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private String address;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/five", exchange -> {
            headers.add(exchange.getRequestHeaders().getFirst("User-Agent"));
            headers.add(exchange.getRequestHeaders().getFirst("Accept"));
            exchange.sendResponseHeaders(200, 5);
            exchange.getResponseBody().write(new byte[] {1, 2, 3, 4, 5});
            exchange.close();
        });
        server.createContext("/moved", exchange -> {
            exchange.getResponseHeaders().add("Location", "/five");
            exchange.sendResponseHeaders(302, -1);
            exchange.close();
        });
        server.start();
        address = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private static HttpDownload download(HttpClient.Redirect redirects, int maxBytes) {
        return new HttpDownload(redirects, Duration.ofSeconds(10), maxBytes, "FT_TEST", "1.2");
    }

    @Test
    void sendsOurHeadersAndTakesAnAnswerUpToTheLimit() throws Exception {
        byte[] bytes = download(HttpClient.Redirect.NEVER, 5).get(address + "/five", "image/png");
        assertArrayEquals(new byte[] {1, 2, 3, 4, 5}, bytes);
        assertEquals(List.of("forge-table/1.2", "image/png"), headers);
    }

    @Test
    void refusesALargerAnswerAndNamesTheLimit() {
        HttpDownload http = download(HttpClient.Redirect.NEVER, 4);
        IOException e = assertThrows(IOException.class, () -> http.get(address + "/five", "*/*"));
        assertTrue(e.getMessage().contains("4 bytes (FT_TEST)"), e.getMessage());
    }

    @Test
    void followsARedirectOnlyIfAskedTo() throws Exception {
        assertEquals(5, download(HttpClient.Redirect.NORMAL, 5).get(address + "/moved", "*/*").length);
        HttpDownload http = download(HttpClient.Redirect.NEVER, 5);
        IOException e = assertThrows(IOException.class, () -> http.get(address + "/moved", "*/*"));
        assertTrue(e.getMessage().contains("HTTP 302"), e.getMessage());
    }
}
