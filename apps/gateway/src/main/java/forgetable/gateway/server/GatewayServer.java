package forgetable.gateway.server;

import com.fasterxml.jackson.core.JsonProcessingException;
import forgetable.gateway.deck.GermanNames;
import forgetable.gateway.images.CardImages;
import forgetable.gateway.images.ImageCache;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ProtocolJson;
import forgetable.gateway.protocol.ProtocolVersion;
import forgetable.gateway.protocol.ServerMessage;
import io.javalin.Javalin;
import io.javalin.http.Context;
import io.javalin.http.staticfiles.Location;
import io.javalin.websocket.WsContext;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * HTTP + WebSocket server. Serves the built web client at /, the test console at /console/,
 * the players' stored settings at /profile and the game protocol at /ws.
 * Checks here: allowed Origin, rate limit, message size, valid JSON, heartbeat timeout.
 * Everything else is passed to the connection's Session.
 */
public final class GatewayServer {

    private final GatewaySettings settings;
    private final RoomRegistry registry;
    private final CardImages images;
    private final ProfileRoutes profiles;
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final Map<String, SendQueue> queues = new ConcurrentHashMap<>();

    /** Heartbeat check, pings, and the time limit for closing a connection. Nothing on it may wait for the network. */
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "ws-timer");
        t.setDaemon(true);
        return t;
    });

    /** Seconds between two pings to a browser, so that proxies and tunnels keep a quiet connection open. */
    private static final int PING_SECONDS = 15;

    /**
     * Runs Session.onClose, one closed connection after the other. Jetty may report a connection as closed on the
     * thread that ends it, inside a send of a full SendQueue: that can be Forge's game thread or one that holds a lock,
     * and onClose takes the room's lock, so both could wait for ever (found by FuzzTest: a spectator's connection broke
     * while a player's dropped). On a thread of its own, onClose never runs inside a send. (An ExecutorService runs
     * submitted tasks on its own threads; a single-thread one keeps them in order.)
     */
    private final ExecutorService closes = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "ws-close");
        t.setDaemon(true);
        return t;
    });

    private Javalin app;

    public GatewayServer(GatewaySettings settings) {
        this(settings, null, null);
    }

    public GatewayServer(GatewaySettings settings, CardImages images) {
        this(settings, images, null);
    }

    /**
     * images: card images (phase 009), served at /img/{id}; null = switched off (no route, imageKey null).
     * profiles: settings and decks kept for the players (phase 065), at /profile; null = switched off (no route).
     */
    public GatewayServer(GatewaySettings settings, CardImages images, ProfileRoutes profiles) {
        this.profiles = profiles;
        this.settings = settings;
        this.images = images;
        this.registry = new RoomRegistry(settings, images == null ? null : images.registry());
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
                System.out.printf(
                        "No web client at %s (FT_WEB_DIR); only the test console is served."
                                + " Build it with: npm run build -w @forge-table/web%n",
                        settings.webDir());
            }
        });
        if (images != null) {
            app.get(
                    "/img/{id}",
                    ctx -> serveImage(ctx, images, ctx.pathParam("id"), ctx.queryParam("art"), ctx.queryParam("crop")));
        }
        app.get("/card-names/de", GatewayServer::serveGermanNames);
        if (profiles != null) {
            profiles.register(app, settings.allowedOrigins());
        }
        app.ws("/ws", ws -> {
            ws.onConnect(ctx -> {
                String origin = ctx.header("Origin");
                if (origin == null || !settings.allowedOrigins().contains(origin)) {
                    ctx.closeSession(Session.POLICY_VIOLATION, "Origin not allowed");
                    return;
                }
                SendQueue queue = new SendQueue(wire(ctx), settings.maxSendQueueBytes(), timer);
                Session session = new Session(transport(queue), registry, settings);
                queues.put(ctx.sessionId(), queue);
                sessions.put(ctx.sessionId(), session);
                send(
                        queue,
                        new ServerMessage.Welcome(
                                ProtocolVersion.VALUE, registry.scenario(), registry.offersScenarios()));
            });
            ws.onMessage(ctx -> {
                Session session = sessions.get(ctx.sessionId());
                SendQueue queue = queues.get(ctx.sessionId());
                if (session == null || queue == null || queue.isClosing() || !session.allowMessage()) {
                    return;
                }
                String text = ctx.message();
                if (text.getBytes(StandardCharsets.UTF_8).length > settings.maxMessageBytes()) {
                    send(
                            queue,
                            new ServerMessage.ProtocolError(
                                    "too_large", "Message exceeds " + settings.maxMessageBytes() + " bytes."));
                    return;
                }
                ClientMessage message;
                try {
                    message = ProtocolJson.readClient(text);
                } catch (JsonProcessingException e) {
                    send(queue, new ServerMessage.ProtocolError("bad_message", e.getOriginalMessage()));
                    return;
                }
                session.onMessage(message);
            });
            ws.onClose(ctx -> {
                SendQueue queue = queues.remove(ctx.sessionId());
                if (queue != null) {
                    queue.stop();
                }
                Session session = sessions.remove(ctx.sessionId());
                if (session != null) {
                    try {
                        closes.execute(session::onClose);
                    } catch (RejectedExecutionException e) {
                        // the server is stopping: nothing to clean up any more
                    }
                }
            });
        });
        app.start(host, port);
        startHeartbeatCheck();
        timer.scheduleWithFixedDelay(
                () -> queues.values().forEach(SendQueue::ping), PING_SECONDS, PING_SECONDS, TimeUnit.SECONDS);
        return app.port();
    }

    /**
     * GET /img/{id}: a card image from the gateway's cache (downloaded from Scryfall on a miss).
     * Only ids the gateway handed out in a game state, or already has on disk, are served; anything
     * else is a 404. An id always means the same image, so browsers may keep it for a year.
     * With ?art=standard it is the image of a regular printing of the same card (client setting
     * "Standard card art"); see {@link forgetable.gateway.images.StandardArt}.
     * With ?crop=art it is only the artwork (client setting "Cards show").
     */
    static void serveImage(Context ctx, CardImages images, String id, String art, String crop)
            throws InterruptedException {
        boolean sure = true;
        if ("standard".equals(art)) {
            String standardId = images.registry().standardIdFor(id);
            // Unknown since a restart: the card itself for now, but not cached as if it were the standard art.
            sure = standardId != null;
            id = sure ? standardId : id;
        }
        ImageCache.Image image = images.cache().get(id, "art".equals(crop));
        if (image == null) {
            ctx.status(404);
            ctx.header("Cache-Control", "no-store"); // may work later (network back, retry time passed)
            ctx.result("No image");
            return;
        }
        // The image of an id never changes; which printing is the standard art may (a better choice in StandardArt,
        // a Forge update), so browsers keep that answer for a day only.
        String cache =
                !sure ? "no-store" : art == null ? "public, max-age=31536000, immutable" : "public, max-age=86400";
        ctx.header("Cache-Control", cache);
        ctx.contentType(image.contentType());
        ctx.result(image.bytes());
    }

    /**
     * GET /card-names/de: Forge's German card names as JSON {"Shock": "Schock", …} (phase 081). Asked for only by
     * clients that show them (about 0.5 MB, compressed by Javalin); the names change only with a new Forge version.
     */
    static void serveGermanNames(Context ctx) {
        ctx.header("Cache-Control", "public, max-age=86400");
        ctx.json(GermanNames.all());
    }

    public void stop() {
        timer.shutdownNow();
        if (app != null) {
            app.stop();
        }
        queues.values().forEach(SendQueue::stop); // in case Jetty did not report every connection as closed
        registry.shutdown();
        closes.shutdownNow();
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
        long timeoutMillis = settings.heartbeatTimeoutSeconds() * 1000L;
        long every = Math.max(1, settings.heartbeatTimeoutSeconds() / 3);
        timer.scheduleWithFixedDelay(
                () -> {
                    long now = System.currentTimeMillis();
                    for (Map.Entry<String, Session> e : sessions.entrySet()) {
                        if (now - e.getValue().lastMessageMillis() > timeoutMillis) {
                            SendQueue queue = queues.get(e.getKey());
                            if (queue != null) {
                                queue.close(1001, "Heartbeat timeout");
                            }
                        }
                    }
                },
                every,
                every,
                TimeUnit.SECONDS);
    }

    private static Session.Transport transport(SendQueue queue) {
        return new Session.Transport() {
            @Override
            public void send(ServerMessage message) {
                GatewayServer.send(queue, message);
            }

            @Override
            public void close(int statusCode, String reason) {
                queue.close(statusCode, reason);
            }
        };
    }

    /** What the queue does with the real connection. Only its thread writes, so no two threads write at once. */
    private static SendQueue.Wire wire(WsContext ctx) {
        return new SendQueue.Wire() {
            @Override
            public void send(String text) {
                ctx.send(text);
            }

            @Override
            public void ping() {
                ctx.sendPing();
            }

            @Override
            public void close(int statusCode, String reason) {
                ctx.closeSession(statusCode, reason);
            }

            @Override
            public void cut() {
                ctx.session.disconnect();
            }
        };
    }

    /** Puts the message in line and returns at once. */
    private static void send(SendQueue queue, ServerMessage message) {
        queue.send(ProtocolJson.write(message));
    }
}
