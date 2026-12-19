package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/**
 * The server closes connections that stay silent (heartbeat) or send too much (rate limit).
 * Real WebSockets against a real server, with limits small enough for a short test.
 */
class ConnectionLimitsTest {

    private static final String ORIGIN = "http://localhost:5173";
    private static final String PING = "{\"type\":\"ping\"}";

    private GatewayServer server;

    @AfterEach
    void stop() {
        if (server != null) {
            server.stop();
        }
    }

    @Test
    void closesSilentConnection() throws Exception {
        Client client = connect(start(20, 40, 1));

        assertEquals(1001, client.closeCode.get(10, TimeUnit.SECONDS));
    }

    @Test
    void keepsConnectionThatSendsPings() throws Exception {
        Client client = connect(start(20, 40, 2));

        // 5 s is well past the timeout of 2 s.
        for (int i = 0; i < 20; i++) {
            client.send(PING);
            Thread.sleep(250);
        }
        assertFalse(client.closeCode.isDone(), "connection closed although it sent pings");
    }

    @Test
    void closesConnectionThatKeepsSendingTooMuch() throws Exception {
        Client client = connect(start(1, 5, 45));

        // 5 messages are allowed, 5 more are dropped, then the server closes. Not one message more than needed:
        // one that arrives after the close can make the system reset the connection, and the close code is lost.
        for (int i = 0; i < 10; i++) {
            client.send(PING);
        }
        // On a slow machine a token may have come back (1 per second): then it takes another message.
        for (int i = 0; i < 10 && !closedWithin(client, 500); i++) {
            client.send(PING);
        }
        assertEquals(Session.POLICY_VIOLATION, client.closeCode.get(10, TimeUnit.SECONDS));
        assertTrue(client.received.toString().contains("rate_limited"), "the client is warned first");
    }

    private static boolean closedWithin(Client client, int millis) throws Exception {
        try {
            client.closeCode.get(millis, TimeUnit.MILLISECONDS);
            return true;
        } catch (TimeoutException e) {
            return false;
        }
    }

    private int start(int ratePerSecond, int burst, int heartbeatTimeoutSeconds) {
        GatewaySettings settings = new GatewaySettings(
                List.of(ORIGIN),
                65536,
                ratePerSecond,
                burst,
                heartbeatTimeoutSeconds,
                900,
                120,
                20,
                1800,
                300,
                2000,
                10,
                Path.of("no-deck.txt"),
                Path.of("no-web-dir"));
        server = new GatewayServer(settings);
        return server.start("127.0.0.1", 0);
    }

    private static Client connect(int port) throws Exception {
        Client client = new Client();
        client.socket = HttpClient.newHttpClient()
                .newWebSocketBuilder()
                .header("Origin", ORIGIN)
                .buildAsync(URI.create("ws://127.0.0.1:" + port + "/ws"), client)
                .get(10, TimeUnit.SECONDS);
        return client;
    }

    /** Remembers what the server sent and the code it closed the connection with. */
    private static final class Client implements WebSocket.Listener {
        /** A CompletableFuture is a value that arrives later; get() waits for it. */
        final CompletableFuture<Integer> closeCode = new CompletableFuture<>();

        /** StringBuffer, not StringBuilder: written by the WebSocket thread, read by the test. */
        final StringBuffer received = new StringBuffer();

        WebSocket socket;

        void send(String text) throws Exception {
            socket.sendText(text, true).get(10, TimeUnit.SECONDS);
        }

        @Override
        public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
            received.append(data);
            webSocket.request(1); // ask for the next message
            return null;
        }

        @Override
        public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
            closeCode.complete(statusCode);
            return null;
        }

        @Override
        public void onError(WebSocket webSocket, Throwable error) {
            closeCode.completeExceptionally(error);
        }
    }
}
