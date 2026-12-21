package forgetable.gateway.server;

import forge.card.CardEdition;
import forge.deck.Deck;
import forge.deck.DeckgenUtil;
import forge.game.GameType;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.deck.GameModes;
import forgetable.gateway.deck.PreconDecks;
import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.forge.Puzzles;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.PuzzleInfo;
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
    record Membership(Room room, Seat seat, String token) {}

    /** Result of creating, joining or resuming a draft. */
    record DraftMembership(DraftPod pod, DraftSeat seat, String token) {}

    private final GatewaySettings settings;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final Map<String, Seat> seatsByTokenHash = new ConcurrentHashMap<>();
    private final Map<Seat, Room> roomsBySeat = new ConcurrentHashMap<>();
    private final ScheduledExecutorService timers;
    private final ImageRegistry images;
    private final DraftSettings draftSettings;
    private final Map<String, DraftPod> drafts = new ConcurrentHashMap<>();
    private final Map<String, DraftSeat> draftSeatsByTokenHash = new ConcurrentHashMap<>();
    private final Map<DraftSeat, DraftPod> podsBySeat = new ConcurrentHashMap<>();
    private final DraftReplays replays;

    public RoomRegistry(GatewaySettings settings) {
        this(settings, null);
    }

    /** images: card image ids for game states (phase 009); null = images switched off. */
    public RoomRegistry(GatewaySettings settings, ImageRegistry images) {
        this(settings, images, DraftSettings.fromConfig());
    }

    public RoomRegistry(GatewaySettings settings, ImageRegistry images, DraftSettings draftSettings) {
        this.settings = settings;
        this.images = images;
        this.draftSettings = draftSettings;
        this.replays = new DraftReplays(this, images, draftSettings.maxReplays());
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
        for (DraftPod pod : drafts.values()) {
            forget(pod);
        }
    }

    DraftReplays replays() {
        return replays;
    }

    /** Card image ids (phase 009); null = images switched off. */
    ImageRegistry images() {
        return images;
    }

    DraftSettings draftSettings() {
        return draftSettings;
    }

    /** True if a pod in its lobby or drafting uses this seed: a replay would show its packs (phase 015). */
    boolean seedIsSecret(long seed) {
        for (DraftPod pod : drafts.values()) {
            if (pod.keepsSeedSecret(seed)) {
                return true;
            }
        }
        return false;
    }

    // ------------------------------------------------------------------ create / join / resume

    Membership create(String playerName, String opponent, String aiDeckText, String aiLevel, String mode) {
        if (!Seat.HUMAN.equals(opponent) && !Seat.AI.equals(opponent)) {
            throw new RoomException("bad_message", "opponent must be \"human\" or \"ai\".");
        }
        GameType type;
        try {
            type = GameModes.gameType(mode);
        } catch (IllegalArgumentException e) {
            throw new RoomException("bad_message", e.getMessage());
        }
        String aiProfile = AiLevels.profileOf(aiLevel);
        Deck aiDeck = null;
        if (Seat.AI.equals(opponent)) {
            aiDeck = loadAiDeck(aiDeckText, type);
        }
        Room room = newRoom(opponent, type);
        if (aiDeck != null) {
            room.seatAi(aiDeck, AiNames.forDeck(aiDeck, random), aiProfile);
        }
        return takeSeat(room, playerName);
    }

    /**
     * A puzzle room (phase 053): the player against Forge's AI, both with empty decks because Forge's puzzle sets
     * every zone. The room starts at once; the caller enters it like a created room.
     */
    Membership startPuzzle(String playerName, String puzzleId) {
        PuzzleInfo puzzle = puzzleId == null ? null : Puzzles.find(puzzleId);
        if (puzzle == null) {
            throw new RoomException("bad_puzzle", "Forge has no puzzle " + puzzleId + ".");
        }
        Room room = newRoom(Seat.AI, GameType.Constructed);
        room.configurePuzzle(puzzle);
        room.seatAi(new Deck(), "Puzzle (AI)", AiLevels.FORGE_DEFAULT);
        Membership m = takeSeat(room, playerName);
        room.presetDeck(m.seat(), new Deck());
        return m;
    }

    private synchronized Room newRoom(String opponent, GameType mode) {
        if (rooms.size() >= settings.maxRooms()) {
            throw new RoomException("too_many_rooms", "The gateway has no room left. Try again later.");
        }
        Room room = new Room(freeCode(), opponent, mode, settings, timers, images);
        rooms.put(room.code, room);
        return room;
    }

    /** A code used by no room and no draft (callers hold the registry lock). */
    private String freeCode() {
        String code;
        do {
            code = randomCode();
        } while (rooms.containsKey(code) || drafts.containsKey(code));
        return code;
    }

    /**
     * A match between two drafters (phase 010): a normal room whose seats are filled with the drafted
     * decks and start at once. b null = player a against the AI drafter named nameB with Forge's deck.
     * Phase 012: Forge's limited game type, games per match, and the pod's listener for the result.
     */
    void startDraftMatch(
            Session a,
            String nameA,
            Deck deckA,
            Session b,
            String nameB,
            Deck deckB,
            GameType type,
            int bestOf,
            Room.ResultListener listener) {
        if (a == null) {
            throw new RoomException("not_connected", "The player is not connected.");
        }
        Room room = newRoom(b == null ? Seat.AI : Seat.HUMAN, GameType.Constructed);
        // Phase 012: Forge changes the Deck object when someone sideboards, so every match gets copies and
        // starts with the decks as built ("new Deck(other)" copies all sections).
        room.configureMatch(type, bestOf, listener);
        if (b == null) {
            room.seatAi(new Deck(deckB), nameB, AiLevels.FORGE_DEFAULT);
        }
        Membership ma = takeSeat(room, nameA);
        room.presetDeck(ma.seat(), new Deck(deckA));
        Membership mb = null;
        if (b != null) {
            mb = takeSeat(room, nameB);
            room.presetDeck(mb.seat(), new Deck(deckB));
        }
        a.enterMatch(ma);
        if (b != null) {
            b.enterMatch(mb);
        }
        if (room.setReady(ma.seat(), true)) {
            room.startGameInBackground();
        }
    }

    // ------------------------------------------------------------------ drafts (phase 010)

    DraftMembership createDraft(
            String playerName, String format, Integer bestOf, String setCode, String seedText, Integer seats) {
        String set = setCode == null || setCode.isBlank() ? draftSettings.defaultSet() : setCode;
        CardEdition edition = DraftSets.find(set);
        if (edition == null) {
            throw new RoomException("bad_set", "Forge has no draftable set " + set + ".");
        }
        int seatCount = seats == null ? draftSettings.defaultSeats() : seats;
        if (seatCount < 2 || seatCount > 8) {
            throw new RoomException("bad_seats", "A draft has 2 to 8 seats.");
        }
        long seed = DraftPod.parseSeed(seedText);
        DraftPod.Format podFormat = DraftPod.Format.parse(format);
        int games = DraftPod.checkBestOf(bestOf == null ? DraftPod.DEFAULT_BEST_OF : bestOf);
        DraftPod pod;
        synchronized (this) {
            if (drafts.size() >= draftSettings.maxDrafts()) {
                throw new RoomException("too_many_drafts", "The gateway has no draft left. Try again later.");
            }
            pod = new DraftPod(
                    freeCode(),
                    podFormat,
                    games,
                    edition,
                    seed,
                    seatCount,
                    settings,
                    draftSettings,
                    timers,
                    images,
                    this);
            drafts.put(pod.code, pod);
        }
        return takeDraftSeat(pod, playerName);
    }

    DraftMembership joinDraft(String code, String playerName) {
        DraftPod pod = drafts.get(normalizeCode(code));
        if (pod == null) {
            throw new RoomException("draft_not_found", "No free seat in a draft with this code.");
        }
        return takeDraftSeat(pod, playerName);
    }

    DraftMembership resumeDraft(String token) {
        DraftSeat seat = token == null ? null : draftSeatsByTokenHash.get(hash(token));
        DraftPod pod = seat == null ? null : podsBySeat.get(seat);
        if (pod == null) {
            throw new RoomException("invalid_draft_token", "This draft session is no longer valid.");
        }
        return new DraftMembership(pod, seat, token);
    }

    void leaveDraft(DraftPod pod, DraftSeat seat) {
        String hash = pod.leave(seat);
        if (hash != null) {
            draftSeatsByTokenHash.remove(hash);
        }
        podsBySeat.remove(seat);
    }

    private DraftMembership takeDraftSeat(DraftPod pod, String playerName) {
        String token = newToken();
        String tokenHash = hash(token);
        DraftSeat seat = pod.takeSeat(playerName, tokenHash);
        draftSeatsByTokenHash.put(tokenHash, seat);
        podsBySeat.put(seat, pod);
        return new DraftMembership(pod, seat, token);
    }

    private void forget(DraftPod pod) {
        drafts.remove(pod.code, pod);
        for (String h : pod.close()) {
            DraftSeat seat = draftSeatsByTokenHash.remove(h);
            if (seat != null) {
                podsBySeat.remove(seat);
            }
        }
    }

    /** For tests: the draft with this code, or null. */
    DraftPod draft(String code) {
        return drafts.get(normalizeCode(code));
    }

    int draftCount() {
        return drafts.size();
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
        for (DraftPod pod : drafts.values()) {
            if (pod.isExpired(nowMillis)) {
                forget(pod);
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

    /**
     * The AI's deck: the text, or the gateway's default (FT_AI_DECK; in Commander a random commander precon; in Brawl,
     * Oathbreaker and Tiny Leaders a deck Forge builds around a random commander of that format, as its own "random
     * deck" does, since Forge has no precons for them).
     */
    private Deck loadAiDeck(String aiDeckText, GameType mode) {
        try {
            Deck deck;
            if (aiDeckText != null) {
                deck = ForgeDecks.fromText("AI", aiDeckText);
            } else if (mode == GameType.Commander) {
                List<String> precons = PreconDecks.commanderTexts();
                deck = ForgeDecks.fromText("AI", precons.get(random.nextInt(precons.size())));
            } else if (GameModes.isCommanderType(mode)) {
                deck = generatedDeck(mode);
            } else {
                deck = ForgeDecks.fromFile(settings.aiDeckPath());
            }
            if (deck.getMain().countAll() == 0) {
                throw new RoomException("invalid_deck", "The AI deck is empty.");
            }
            String problem = GameModes.deckProblem(deck, mode);
            if (problem != null) {
                throw new RoomException("invalid_deck", "AI deck: " + problem);
            }
            return deck;
        } catch (IllegalArgumentException | IOException e) {
            throw new RoomException("invalid_deck", e.getMessage());
        }
    }

    /** How often Forge may build a random deck with a commander before the room is refused. */
    private static final int DECK_GENERATION_TRIES = 10;

    /**
     * A deck Forge builds around a random commander of the format (Forge's "random deck"). Forge's generator now and
     * then adds a card Forge's own deck check refuses (seen: Gleemox in Oathbreaker), so it builds another one until
     * a deck passes that check; the verdict stays Forge's.
     */
    static Deck generatedDeck(GameType mode) {
        Deck deck = null;
        for (int i = 0; i < DECK_GENERATION_TRIES; i++) {
            deck = DeckgenUtil.generateCommanderDeck(true, mode);
            if (GameModes.deckProblem(deck, mode) == null) {
                return deck;
            }
        }
        return deck; // loadAiDeck names Forge's problem with the last one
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
