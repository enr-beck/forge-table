package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Settings and decks kept on the gateway under a personal code (phase 065). */
class ProfileRoutesTest {

    private static final String ORIGIN = "http://localhost:5173";
    private static final ObjectMapper JSON = new ObjectMapper();

    @TempDir
    private Path dir;

    private final HttpClient http = HttpClient.newHttpClient();
    private GatewayServer server;
    private int port;

    @AfterEach
    void stop() {
        if (server != null) {
            server.stop();
        }
    }

    @Test
    void keepsAProfileUnderItsCodeAlsoAfterARestart() throws Exception {
        start(10, 1000, 100);
        HttpResponse<String> created = send("POST", null, "{\"data\":{\"a\":\"1\"}}", ORIGIN);
        assertEquals(201, created.statusCode());
        String code = json(created).get("code").asText();
        assertEquals(ProfileStore.CODE_LENGTH, code.length());

        server.stop();
        start(10, 1000, 100);
        HttpResponse<String> loaded = send("GET", code, null, null);
        assertEquals(200, loaded.statusCode());
        assertEquals("{\"a\":\"1\"}", json(loaded).get("data").toString());
        assertEquals("no-store", loaded.headers().firstValue("Cache-Control").orElse(""));
        assertEquals(200, send("GET", code.toLowerCase(), null, null).statusCode());
    }

    @Test
    void writesTheCodeNowhere() throws Exception {
        start(10, 1000, 100);
        String code = create();
        try (Stream<Path> files = Files.list(dir)) {
            List<Path> all = files.toList();
            assertEquals(1, all.size());
            assertFalse(all.get(0).toString().contains(code));
            assertFalse(Files.readString(all.get(0)).contains(code));
        }
    }

    @Test
    void refusesToOverwriteWhatAnotherBrowserSaved() throws Exception {
        start(10, 1000, 100);
        String code = create();
        assertEquals(
                2,
                json(send("PUT", code, "{\"revision\":1,\"data\":{\"a\":\"2\"}}", ORIGIN))
                        .get("revision")
                        .asInt());

        HttpResponse<String> late = send("PUT", code, "{\"revision\":1,\"data\":{\"a\":\"3\"}}", ORIGIN);
        assertEquals(409, late.statusCode());
        assertEquals("{\"a\":\"2\"}", json(late).get("data").toString());
        assertEquals(2, json(late).get("revision").asInt());
    }

    @Test
    void refusesUnknownCodesOtherOriginsAndBadData() throws Exception {
        start(10, 1000, 100);
        String code = create();
        assertEquals(404, send("GET", "NOSUCHCODE22", null, null).statusCode());
        assertEquals(404, send("GET", null, null, null).statusCode());
        assertEquals(404, send("GET", "../../etc/passwd", null, null).statusCode());
        assertEquals(404, send("PUT", "NOSUCHCODE22", "{\"data\":{}}", ORIGIN).statusCode());
        assertEquals(
                403, send("POST", null, "{\"data\":{}}", "https://evil.example").statusCode());
        assertEquals(
                403, send("PUT", code, "{\"revision\":1,\"data\":{}}", null).statusCode());
        for (String bad : List.of("", "no json", "[]", "{}", "{\"data\":[]}", "{\"data\":{\"a\":1}}")) {
            assertEquals(400, send("POST", null, bad, ORIGIN).statusCode(), bad);
        }
        assertEquals(1, json(send("GET", code, null, null)).get("revision").asInt());
    }

    @Test
    void keepsToTheLimits() throws Exception {
        start(1, 50, 4);
        String tooLarge = "{\"data\":{\"a\":\"" + "x".repeat(50) + "\"}}";
        assertEquals(413, send("POST", null, tooLarge, ORIGIN).statusCode());
        create();
        HttpResponse<String> second = send("POST", null, "{\"data\":{}}", ORIGIN);
        assertEquals(507, second.statusCode());
        assertTrue(second.body().contains("too_many_profiles"), second.body());
        // Four requests at once are allowed here, then one per second.
        boolean limited = false;
        for (int i = 0; i < 10; i++) {
            limited |= send("GET", "NOSUCHCODE22", null, null).statusCode() == 429;
        }
        assertTrue(limited);
    }

    private String create() throws Exception {
        return json(send("POST", null, "{\"data\":{\"a\":\"1\"}}", ORIGIN))
                .get("code")
                .asText();
    }

    private void start(int maxProfiles, int maxBytes, int burst) {
        GatewaySettings settings = new GatewaySettings(
                List.of(ORIGIN),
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
                Path.of("../../decks/backup/green-stompy.txt").toAbsolutePath().normalize(),
                dir.resolve("no-web-client"));
        server = new GatewayServer(settings, null, new ProfileRoutes(dir, maxProfiles, maxBytes, 1, burst));
        port = server.start("127.0.0.1", 0);
    }

    private static JsonNode json(HttpResponse<String> response) throws Exception {
        return JSON.readTree(response.body());
    }

    private HttpResponse<String> send(String method, String code, String body, String origin) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/profile"))
                .method(
                        method,
                        body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        if (code != null) {
            request.header("Authorization", "Bearer " + code);
        }
        if (origin != null) {
            request.header("Origin", origin);
        }
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }
}
