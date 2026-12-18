package forgetable.gateway.server;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import com.fasterxml.jackson.core.JsonProcessingException;

import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ProtocolJson;
import forgetable.gateway.protocol.ProtocolVersion;
import forgetable.gateway.protocol.ServerMessage;
import io.javalin.Javalin;
import io.javalin.http.staticfiles.Location;
import io.javalin.websocket.WsContext;

/**
 * HTTP + WebSocket server. Serves the test console at / and the game protocol at /ws.
 * Checks: allowed Origin, message size, valid JSON. Everything else is passed to the Session.
 */
public final class GatewayServer {

    /** WebSocket close code 1008 = "policy violation". */
    private static final int POLICY_VIOLATION = 1008;

    private final List<String> allowedOrigins;
    private final int maxMessageBytes;
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private Javalin app;

    public GatewayServer(List<String> allowedOrigins, int maxMessageBytes) {
        this.allowedOrigins = allowedOrigins;
        this.maxMessageBytes = maxMessageBytes;
    }

    /** Starts the server and returns the actual port (useful with port 0 = any free port). */
    public int start(String host, int port) {
        app = Javalin.create(config -> config.staticFiles.add("/public", Location.CLASSPATH));
        app.ws("/ws", ws -> {
            ws.onConnect(ctx -> {
                String origin = ctx.header("Origin");
                if (origin == null || !allowedOrigins.contains(origin)) {
                    ctx.closeSession(POLICY_VIOLATION, "Origin not allowed");
                    return;
                }
                ctx.enableAutomaticPings();
                Session session = new Session(message -> send(ctx, message), ctx.sessionId());
                sessions.put(ctx.sessionId(), session);
                send(ctx, new ServerMessage.Welcome(ProtocolVersion.VALUE));
            });
            ws.onMessage(ctx -> {
                Session session = sessions.get(ctx.sessionId());
                if (session == null) {
                    return;
                }
                String text = ctx.message();
                if (text.getBytes(StandardCharsets.UTF_8).length > maxMessageBytes) {
                    send(ctx, new ServerMessage.ProtocolError("too_large", "Message exceeds " + maxMessageBytes + " bytes."));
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
                Session session = sessions.remove(ctx.sessionId());
                if (session != null) {
                    session.onClose();
                }
            });
        });
        app.start(host, port);
        return app.port();
    }

    public void stop() {
        if (app != null) {
            app.stop();
        }
    }

    /** One WebSocket must not be written from two threads at once, hence synchronized on the context. */
    private static void send(WsContext ctx, ServerMessage message) {
        String json = ProtocolJson.write(message);
        synchronized (ctx) {
            try {
                ctx.send(json);
            } catch (RuntimeException e) {
                // Connection already closed: nothing to deliver to.
            }
        }
    }
}
