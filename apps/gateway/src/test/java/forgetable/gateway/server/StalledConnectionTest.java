package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

/**
 * A phone that fell asleep: its connection is there, but nobody reads from it any more. The others in the room must not
 * notice, and the gateway closes the connection. Real sockets against a real server.
 */
class StalledConnectionTest {

    private static final String ORIGIN = "http://localhost:5173";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void theOthersInTheRoomDoNotWait() throws Exception {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        // Heartbeat after 300 s: it must not be what closes the connection.
        GatewayServer server = new GatewayServer(new GatewaySettings(
                        List.of(ORIGIN),
                        65536,
                        1000,
                        1000,
                        300,
                        900,
                        120,
                        20,
                        1800,
                        300,
                        2000,
                        10,
                        Path.of("no-deck.txt"),
                        Path.of("no-web-dir"))
                .withMaxSendQueueBytes(1_000_000));
        int port = server.start("127.0.0.1", 0);
        try (Socket stalled = new Socket()) {
            Reader reader = new Reader();
            WebSocket healthy = HttpClient.newHttpClient()
                    .newWebSocketBuilder()
                    .header("Origin", ORIGIN)
                    .buildAsync(URI.create("ws://127.0.0.1:" + port + "/ws"), reader)
                    .get(10, TimeUnit.SECONDS);
            healthy.sendText(
                    "{\"type\":\"createRoom\",\"playerName\":\"Awake\",\"opponent\":\"human\",\"aiDeck\":null,"
                            + "\"aiLevel\":null,\"mode\":null,\"seats\":2}",
                    true);
            String code = reader.next("joined").path("roomCode").asText();

            openWebSocket(stalled, port);
            // Large answers that nobody reads: they fill the buffers of the network, then the gateway's queue.
            sendFrame(stalled, "{\"type\":\"joinRoom\",\"code\":\"" + code + "\",\"playerName\":\"Asleep\"}");
            while (!connected(reader.next("room"))) {
                // the other one is not in yet
            }
            for (int i = 0; i < 100; i++) {
                sendFrame(stalled, "{\"type\":\"getPrecons\"}");
            }

            // Meanwhile the healthy player does something that everybody in the room is told, again and again.
            long start = System.nanoTime();
            long slowest = 0;
            boolean closed = false;
            for (int i = 0; !closed && System.nanoTime() - start < TimeUnit.SECONDS.toNanos(60); i++) {
                reader.messages.clear();
                long sent = System.nanoTime();
                healthy.sendText("{\"type\":\"setCardBack\",\"cardBack\":\"back-" + i + "\"}", true);
                closed = !connected(reader.next("room"));
                slowest = Math.max(slowest, System.nanoTime() - sent);
                Thread.sleep(20);
            }
            assertTrue(closed, "the stalled connection is closed");
            assertTrue(
                    slowest < TimeUnit.SECONDS.toNanos(2),
                    "slowest answer: " + TimeUnit.NANOSECONDS.toMillis(slowest) + " ms");
        } finally {
            server.stop();
        }
        FakeTable.await(
                "no thread for sending is left",
                () -> Thread.getAllStackTraces().keySet().stream()
                        .noneMatch(t -> t.getName().startsWith("ws-send")));
    }

    /** Whether the room shows a second player who is connected. */
    private static boolean connected(JsonNode message) {
        JsonNode second = message.path("seats").path(1);
        return second.path("connected").asBoolean();
    }

    /** The upgrade from HTTP to WebSocket by hand, because Java's own client reads whether we want it or not. */
    private static void openWebSocket(Socket socket, int port) throws IOException {
        socket.setReceiveBufferSize(8192); // small, so that the connection stalls soon
        socket.connect(new InetSocketAddress("127.0.0.1", port));
        socket.getOutputStream()
                .write(("GET /ws HTTP/1.1\r\nHost: 127.0.0.1:" + port
                                + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                                + "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nOrigin: "
                                + ORIGIN + "\r\n\r\n")
                        .getBytes(StandardCharsets.US_ASCII));
        BufferedReader in =
                new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.US_ASCII));
        String status = in.readLine();
        assertTrue(status.contains("101"), status);
    }

    /** One text message as a WebSocket frame (RFC 6455): kind, length, mask, text. Mask 0 leaves the text as it is. */
    private static void sendFrame(Socket socket, String text) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > 125) {
            throw new IllegalArgumentException("only short messages: " + text);
        }
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(0x81); // a whole message, text
        frame.write(0x80 | bytes.length); // with mask
        frame.write(new byte[4]);
        frame.write(bytes);
        OutputStream out = socket.getOutputStream();
        out.write(frame.toByteArray());
        out.flush();
    }

    /** Collects what the healthy player receives. */
    private static final class Reader implements WebSocket.Listener {
        final BlockingQueue<JsonNode> messages = new LinkedBlockingQueue<>();
        private final StringBuilder part = new StringBuilder();

        @Override
        public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {
            part.append(data);
            if (last) {
                try {
                    messages.add(JSON.readTree(part.toString()));
                } catch (IOException e) {
                    throw new IllegalStateException(e);
                }
                part.setLength(0);
            }
            socket.request(1);
            return null;
        }

        JsonNode next(String type) throws InterruptedException {
            while (true) {
                JsonNode message = messages.poll(60, TimeUnit.SECONDS);
                assertTrue(message != null, "no message \"" + type + "\"");
                assertTrue(!message.path("type").asText().equals("error"), String.valueOf(message));
                if (message.path("type").asText().equals(type)) {
                    return message;
                }
            }
        }
    }
}
