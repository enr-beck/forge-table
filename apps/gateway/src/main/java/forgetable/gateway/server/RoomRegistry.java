package forgetable.gateway.server;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import forge.deck.Deck;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.images.ImageRegistry;

/**
 * All rooms of this gateway: invite codes, session tokens, limits, cleanup.
 *
 * Session tokens are 32 random bytes sent to the browser once; only their SHA-256 hash is kept here
 * (CLAUDE.md, section 3), so a memory dump or log never contains a usable token.
 */
public final class RoomRegistry {

    /** Invite code alphabet without look-alikes (no 0/O, 1/I/L). */
    private static final String CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 6;

    /** Result of creating or joining a room: the seat and the plain token for the browser. */
    record Membership(Room room, Seat seat, String token) {
    }

    private final GatewaySettings settings;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final Map<String, Seat> seatsByTokenHash = new ConcurrentHashMap<>();
    private final Map<Seat, Room> roomsBySeat = new ConcurrentHashMap<>();
    private final ScheduledExecutorService timers;
    private final ImageRegistry images;

    public RoomRegistry(GatewaySettings settings) {
        this(settings, null);
    }

    /** images: card image ids for game states (phase 009); null = images switched off. */
    public RoomRegistry(GatewaySettings settings, ImageRegistry images) {
        this.settings = settings;
        this.images = images;
        this.timers = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "room-timers");
            t.setDaemon(true);
            return t;
        });
        // Remove idle lobbies and old finished rooms every 10 seconds.
        timers.scheduleWithFixedDelay(() -> cleanup(System.currentTimeMillis()), 10, 10, TimeUnit.SECONDS);
    }

    ScheduledExecutorService timers() {
        return timers;
    }

    public void shutdown() {
        timers.shutdownNow();
        for (Room room : rooms.values()) {
            forget(room);
        }
    }

    // ------------------------------------------------------------------ create / join / resume

    Membership create(String playerName, String opponent, String aiDeckText) {
        if (!Seat.HUMAN.equals(opponent) && !Seat.AI.equals(opponent)) {
            throw new RoomException("bad_message", "opponent must be \"human\" or \"ai\".");
        }
        Deck aiDeck = null;
        if (Seat.AI.equals(opponent)) {
            aiDeck = loadAiDeck(aiDeckText);
        }
        Room room;
        synchronized (this) {
            if (rooms.size() >= settings.maxRooms()) {
                throw new RoomException("too_many_rooms", "The gateway has no room left. Try again later.");
            }
            String code;
            do {
                code = randomCode();
            } while (rooms.containsKey(code));
            room = new Room(code, opponent, settings, timers, images);
            rooms.put(code, room);
        }
        if (aiDeck != null) {
            room.seatAi(aiDeck);
        }
        return takeSeat(room, playerName);
    }

    Membership join(String code, String playerName) {
        Room room = rooms.get(normalizeCode(code));
        if (room == null) {
            throw new RoomException("room_not_found", "No free seat in a room with this code.");
        }
        return takeSeat(room, playerName);
    }

    /** Finds the seat a token was issued for, or throws invalid_token. */
    Membership resume(String token) {
        Seat seat = token == null ? null : seatsByTokenHash.get(hash(token));
        Room room = seat == null ? null : roomsBySeat.get(seat);
        if (room == null) {
            throw new RoomException("invalid_token", "This session is no longer valid.");
        }
        return new Membership(room, seat, token);
    }

    /** The seat's player left: the token stops working. */
    void leave(Room room, Seat seat) {
        String hash = room.leave(seat);
        if (hash != null) {
            seatsByTokenHash.remove(hash);
        }
        roomsBySeat.remove(seat);
    }

    // ------------------------------------------------------------------ cleanup

    /** Removes idle lobbies and finished rooms past their time. Public for tests (pass a later "now"). */
    public void cleanup(long nowMillis) {
        for (Room room : rooms.values()) {
            if (room.isExpired(nowMillis)) {
                forget(room);
            }
        }
    }

    int roomCount() {
        return rooms.size();
    }

    // ------------------------------------------------------------------ helpers

    private Membership takeSeat(Room room, String playerName) {
        String token = newToken();
        String tokenHash = hash(token);
        Seat seat = room.takeSeat(playerName, tokenHash);
        seatsByTokenHash.put(tokenHash, seat);
        roomsBySeat.put(seat, room);
        return new Membership(room, seat, token);
    }

    private void forget(Room room) {
        rooms.remove(room.code, room);
        for (String h : room.close()) {
            Seat seat = seatsByTokenHash.remove(h);
            if (seat != null) {
                roomsBySeat.remove(seat);
            }
        }
    }

    private Deck loadAiDeck(String aiDeckText) {
        try {
            Deck deck = aiDeckText == null
                    ? ForgeDecks.fromFile(settings.aiDeckPath())
                    : ForgeDecks.fromText("AI", aiDeckText);
            if (deck.getMain().countAll() == 0) {
                throw new RoomException("invalid_deck", "The AI deck is empty.");
            }
            return deck;
        } catch (IllegalArgumentException | IOException e) {
            throw new RoomException("invalid_deck", e.getMessage());
        }
    }

    private String randomCode() {
        StringBuilder sb = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            sb.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
        }
        return sb.toString();
    }

    static String normalizeCode(String code) {
        return code == null ? "" : code.strip().toUpperCase(Locale.ROOT);
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is part of every Java runtime", e);
        }
    }

    /** For tests: the token hashes currently known (never the tokens themselves). */
    List<String> knownTokenHashes() {
        return List.copyOf(seatsByTokenHash.keySet());
    }
}
