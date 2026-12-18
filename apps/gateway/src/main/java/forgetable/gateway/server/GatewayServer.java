package forgetable.gateway.server;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import com.fasterxml.jackson.core.JsonProcessingException;

import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ProtocolJson;
import forgetable.gateway.protocol.ProtocolVersion;
import forgetable.gateway.protocol.ServerMessage;
import io.javalin.Javalin;
import io.javalin.http.staticfiles.Location;
import io.javalin.websocket.WsContext;

/**
 * HTTP + WebSocket server. Serves the built web client at /, the test console at /console/
 * and the game protocol at /ws.
 * Checks here: allowed Origin, rate limit, message size, valid JSON, heartbeat timeout.
 * Everything else is passed to the connection's Session.
 */
public final class GatewayServer {

    private final GatewaySettings settings;
    private final RoomRegistry registry;
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final Map<String, WsContext> contexts = new ConcurrentHashMap<>();
    private ScheduledExecutorService heartbeat;
    private Javalin app;

    public GatewayServer(GatewaySettings settings) {
        this.settings = settings;
        this.registry = new RoomRegistry(settings);
    }

    /** Starts the server and returns the actual port (useful with port 0 = any free port). */
    public int start(String host, int port) {
        app = Javalin.create(config -> {
            // Test console, packed into the jar (src/main/resources/public/console/).
            config.staticFiles.add("/public", Location.CLASSPATH);
            // Built web client from a folder on disk (EXTERNAL = file system, not the jar). One port for
            // page and WebSocket means one origin and one tunnel when friends play from outside.
            if (Files.isDirectory(settings.webDir())) {
                config.staticFiles.add(settings.webDir().toString(), Location.EXTERNAL);
            } else {
                System.out.printf("No web client at %s (FT_WEB_DIR); only the test console is served."
                        + " Build it with: npm run build -w @forge-table/web%n", settings.webDir());
            }
        });
        app.ws("/ws", ws -> {
            ws.onConnect(ctx -> {
                String origin = ctx.header("Origin");
                if (origin == null || !settings.allowedOrigins().contains(origin)) {
                    ctx.closeSession(Session.POLICY_VIOLATION, "Origin not allowed");
                    return;
                }
                ctx.enableAutomaticPings();
                Session session = new Session(transport(ctx), registry, settings);
                sessions.put(ctx.sessionId(), session);
                contexts.put(ctx.sessionId(), ctx);
                send(ctx, new ServerMessage.Welcome(ProtocolVersion.VALUE));
            });
            ws.onMessage(ctx -> {
                Session session = sessions.get(ctx.sessionId());
                if (session == null || !session.allowMessage()) {
                    return;
                }
                String text = ctx.message();
                if (text.getBytes(StandardCharsets.UTF_8).length > settings.maxMessageBytes()) {
                    send(ctx, new ServerMessage.ProtocolError("too_large",
                            "Message exceeds " + settings.maxMessageBytes() + " bytes."));
                    return;
                }
                ClientMessage message;
                try {
                    message = ProtocolJson.readClient(text);
                } catch (JsonProcessingException e) {
                    send(ctx, new ServerMessage.ProtocolError("bad_message", e.getOriginalMessage()));
                    return;
                }
                session.onMessage(message);
            });
            ws.onClose(ctx -> {
                contexts.remove(ctx.sessionId());
                Session session = sessions.remove(ctx.sessionId());
                if (session != null) {
                    session.onClose();
                }
            });
        });
        app.start(host, port);
        startHeartbeatCheck();
        return app.port();
    }

    public void stop() {
        if (heartbeat != null) {
            heartbeat.shutdownNow();
        }
        if (app != null) {
            app.stop();
        }
        registry.shutdown();
    }

    /** For tests: the room registry behind this server. */
    RoomRegistry registry() {
        return registry;
    }

    /**
     * Closes connections that sent nothing (not even a ping) for FT_HEARTBEAT_TIMEOUT_SECONDS.
     * The browser then reconnects and resumes its seat.
     */
    private void startHeartbeatCheck() {
        heartbeat = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "heartbeat-check");
            t.setDaemon(true);
            return t;
        });
        long timeoutMillis = settings.heartbeatTimeoutSeconds() * 1000L;
        long every = Math.max(1, settings.heartbeatTimeoutSeconds() / 3);
        heartbeat.scheduleWithFixedDelay(() -> {
            long now = System.currentTimeMillis();
            for (Map.Entry<String, Session> e : sessions.entrySet()) {
                if (now - e.getValue().lastMessageMillis() > timeoutMillis) {
                    WsContext ctx = contexts.get(e.getKey());
                    if (ctx != null) {
                        ctx.closeSession(1001, "Heartbeat timeout");
                    }
                }
            }
        }, every, every, TimeUnit.SECONDS);
    }

    private static Session.Transport transport(WsContext ctx) {
        return new Session.Transport() {
            @Override
            public void send(ServerMessage message) {
                GatewayServer.send(ctx, message);
            }

            @Override
            public void close(int statusCode, String reason) {
                try {
                    ctx.closeSession(statusCode, reason);
                } catch (RuntimeException e) {
                    // already closed
                }
            }
        };
    }

    /**
     * One WebSocket must not be written from two threads at once, hence synchronized on the context.
     * Catches every exception: Javalin (written in Kotlin) can throw a checked IOException here without
     * declaring it when the connection just dropped, and it must never reach Forge's game thread.
     */
    private static void send(WsContext ctx, ServerMessage message) {
        String json = ProtocolJson.write(message);
        synchronized (ctx) {
            try {
                ctx.send(json);
            } catch (Exception e) {
                // Connection already closed: nothing to deliver to.
            }
        }
    }
}
