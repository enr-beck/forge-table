package forgetable.gateway.server;

import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;

/**
 * One browser connection. It may be attached to a seat of a room (after createRoom, joinRoom or
 * resume); the seat, not the connection, is the player – so a player survives a reconnect.
 *
 * This class is the connection: limits, closing, errors. What the messages do is in RoomMessages, DeckMessages and
 * DraftMessages; each says whether a message was one of its own.
 *
 * Threads: onMessage runs on the WebSocket thread, onClose on GatewayServer's "ws-close" thread, so a connection can
 * close while a message of it still takes a seat (see closed). Game clicks are handed to the seat's action thread;
 * replies go straight to the waiting game thread.
 */
public final class Session {

    /** How the session talks to its WebSocket. Implemented by GatewayServer. */
    public interface Transport {
        void send(ServerMessage message);

        void close(int statusCode, String reason);
    }

    /** WebSocket close code 1008 = "policy violation". */
    static final int POLICY_VIOLATION = 1008;
    /** Extra tokens a wrong room code costs, so guessing codes is slow. */
    private static final int WRONG_CODE_PENALTY = 1;

    /** Error code for a message type nobody handles; a test sends every type and looks for it. */
    static final String UNHANDLED = "unhandled_message";

    private final Transport transport;
    private final RateLimiter limiter;
    private final int maxViolations;
    private volatile long lastMessageMillis = System.currentTimeMillis();
    private int violations;
    /**
     * The connection is gone. onClose sets this before it looks for a seat to let go, and whoever takes a seat looks at
     * it afterwards: whichever comes first, one of the two lets go of the seat.
     */
    private volatile boolean closed;

    private final DeckMessages decks;
    private final RoomMessages rooms;
    private final DraftMessages drafts;

    public Session(Transport transport, RoomRegistry registry, GatewaySettings settings) {
        this.transport = transport;
        this.limiter = new RateLimiter(settings.rateLimitPerSecond(), settings.rateLimitBurst());
        // After as many rejected messages as the burst size, the client is clearly misbehaving.
        this.maxViolations = settings.rateLimitBurst();
        this.decks = new DeckMessages(this, registry);
        this.rooms = new RoomMessages(this, registry);
        this.drafts = new DraftMessages(this, registry);
    }

    /**
     * Called for every incoming frame before it is parsed. Returns false if it must be dropped
     * (rate limit); closes the connection after too many dropped messages.
     */
    public boolean allowMessage() {
        lastMessageMillis = System.currentTimeMillis();
        if (limiter.tryTake()) {
            return true;
        }
        violations++;
        if (violations == 1 || violations % 10 == 0) {
            send(new ServerMessage.ProtocolError("rate_limited", "Too many messages; slow down."));
        }
        if (violations >= maxViolations) {
            transport.close(POLICY_VIOLATION, "Rate limit exceeded");
        }
        return false;
    }

    public long lastMessageMillis() {
        return lastMessageMillis;
    }

    public void onMessage(ClientMessage message) {
        try {
            if (message instanceof ClientMessage.Ping) {
                send(new ServerMessage.Pong());
            } else if (!rooms.handle(message) && !decks.handle(message) && !drafts.handle(message)) {
                throw new RoomException(UNHANDLED, "The gateway does not handle this message.");
            }
        } catch (RoomException e) {
            sendError(e);
        }
    }

    /** Runs an attempt with a room code or session token; a wrong one costs extra, so guessing is slow. */
    void attempt(Runnable withCode) {
        try {
            withCode.run();
        } catch (RoomException e) {
            limiter.penalize(WRONG_CODE_PENALTY);
            throw e;
        }
    }

    /** For whoever has just taken a seat, see closed. */
    boolean isClosed() {
        return closed;
    }

    void sendError(RoomException e) {
        send(new ServerMessage.ProtocolError(e.code(), e.getMessage() == null ? "" : e.getMessage()));
    }

    /** Connection closed: the seat stays (a game waits for a resume, see Room.detach). */
    public void onClose() {
        closed = true;
        rooms.stopWatching();
        rooms.detachSeat();
        drafts.detachSeat();
    }

    public void send(ServerMessage message) {
        transport.send(message);
    }

    void close(int statusCode, String reason) {
        transport.close(statusCode, reason);
    }

    /** Another connection resumed this seat (e.g. a second tab): this one is told and closed. */
    void replaced() {
        rooms.forget();
        send(new ServerMessage.ProtocolError("replaced", "This seat was opened in another window."));
        transport.close(1000, "Replaced by another connection");
    }

    /** The room was removed; the connection stays open but has no seat anymore (and watches nothing). */
    void leftRoom() {
        rooms.forget();
    }

    /** Another connection resumed this draft seat: this one is told and closed. */
    void draftReplaced() {
        drafts.forget();
        send(new ServerMessage.ProtocolError("draft_replaced", "This draft seat was opened in another window."));
        transport.close(1000, "Replaced by another connection");
    }

    /** The draft was removed; the connection stays open. */
    void leftDraft() {
        drafts.forget();
    }

    /** A drafted match starts (phase 010): a previous match of this connection is left (conceded) first. */
    void enterMatch(RoomRegistry.Membership m) {
        rooms.enterMatch(m);
    }
}
