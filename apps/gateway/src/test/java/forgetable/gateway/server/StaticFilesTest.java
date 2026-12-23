package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * The gateway serves the built web client at / (from FT_WEB_DIR) and the test console at /console/.
 * (@TempDir gives each test a fresh, automatically deleted folder.)
 */
class StaticFilesTest {

    private final HttpClient http = HttpClient.newHttpClient();
    private GatewayServer server;

    @AfterEach
    void stop() {
        if (server != null) {
            server.stop();
        }
    }

    @Test
    void servesWebClientAtRootAndConsoleBelowIt(@TempDir Path webDir) throws Exception {
        Files.writeString(webDir.resolve("index.html"), "<html>web-client-marker</html>");
        Files.createDirectories(webDir.resolve("assets"));
        Files.writeString(webDir.resolve("assets/app.js"), "console.log('app-marker');");
        int port = start(webDir);

        HttpResponse<String> root = get(port, "/");
        assertEquals(200, root.statusCode());
        assertTrue(root.body().contains("web-client-marker"), root.body());

        HttpResponse<String> asset = get(port, "/assets/app.js");
        assertEquals(200, asset.statusCode());
        assertTrue(asset.body().contains("app-marker"));

        HttpResponse<String> console = get(port, "/console/");
        assertEquals(200, console.statusCode());
        assertTrue(console.body().contains("test console"), "console page expected");
    }

    @Test
    void startsWithoutWebClient(@TempDir Path parent) throws Exception {
        int port = start(parent.resolve("missing"));

        assertEquals(200, get(port, "/console/").statusCode());
        assertEquals(404, get(port, "/").statusCode());
    }

    /** The German card names (phase 081) are one JSON object from English to German. */
    @Test
    void servesGermanCardNames(@TempDir Path parent) throws Exception {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        int port = start(parent.resolve("missing"));

        HttpResponse<String> names = get(port, "/card-names/de");
        assertEquals(200, names.statusCode());
        assertTrue(names.headers().firstValue("Content-Type").orElse("").startsWith("application/json"));
        assertTrue(names.body().contains("\"Lightning Bolt\":\"Blitzschlag\""));
        assertEquals(404, get(port, "/card-names/fr").statusCode());
    }

    private int start(Path webDir) {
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
                Path.of("../../decks/backup/green-stompy.txt").toAbsolutePath().normalize(),
                webDir);
        server = new GatewayServer(settings);
        return server.start("127.0.0.1", 0);
    }

    private HttpResponse<String> get(int port, String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .build();
        return http.send(request, HttpResponse.BodyHandlers.ofString());
    }
}
