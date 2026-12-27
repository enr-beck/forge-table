package forgetable.gateway.server;

import forge.deck.Deck;
import forge.game.GameType;
import forgetable.gateway.Threads;
import forgetable.gateway.deck.GameModes;
import forgetable.gateway.forge.Puzzles;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.PuzzleInfo;
import forgetable.gateway.protocol.ScenarioInfo;
import java.io.IOException;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * All rooms and drafts of this gateway: invite codes, session tokens (SeatTokens), limits, cleanup.
 */
public final class RoomRegistry {

    /** Invite code alphabet without look-alikes (no 0/O, 1/I/L). */
    private static final String CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    private static final int CODE_LENGTH = 6;

    /** Result of creating or joining a room: the seat and the plain token for the browser. */
    record Membership(Room room, Seat seat, String token) {}

    /** Result of creating, joining or resuming a draft. */
    record DraftMembership(DraftPod pod, DraftSeat seat, String token) {}

    /** What a session token stands for. */
    private record Place(Room room, Seat seat) {}

    private record DraftPlace(DraftPod pod, DraftSeat seat) {}

    private final GatewaySettings settings;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final SeatTokens<Place> tokens = new SeatTokens<>();
    private final AiDecks aiDecks;
    private final ScheduledExecutorService timers;
    private final ImageRegistry images;
    private final DraftSettings draftSettings;
    private final Map<String, DraftPod> drafts = new ConcurrentHashMap<>();
    private final SeatTokens<DraftPlace> draftTokens = new SeatTokens<>();
    private final DraftReplays replays;
    private final DeckLinks deckLinks = new DeckLinks();
    /** One thread for all card suggestions, so a website is asked one question at a time (phase 083). */
    private final ExecutorService suggestionThread =
            Executors.newSingleThreadExecutor(Threads.daemons("card-suggestions"));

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
        this.aiDecks = new AiDecks(settings.aiDeckPath(), random);
        this.replays = new DraftReplays(this, images, draftSettings.maxReplays());
        this.timers = Executors.newSingleThreadScheduledExecutor(Threads.daemons("room-timers"));
        // Remove idle lobbies and old finished rooms every 10 seconds.
        timers.scheduleWithFixedDelay(() -> cleanup(System.currentTimeMillis()), 10, 10, TimeUnit.SECONDS);
    }

    ScheduledExecutorService timers() {
        return timers;
    }

    public void shutdown() {
        timers.shutdownNow();
        suggestionThread.shutdownNow();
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

    DeckLinks deckLinks() {
        return deckLinks;
    }

    ExecutorService suggestionThread() {
        return suggestionThread;
    }

    /** Card image ids (phase 009); null = images switched off. */
    ImageRegistry images() {
        return images;
    }

    DraftSettings draftSettings() {
        return draftSettings;
    }

    /** True if a pod whose packs or pools are still secret uses this seed: a replay would show them (phase 015). */
    boolean seedIsSecret(long seed) {
        for (DraftPod pod : drafts.values()) {
            if (pod.keepsSeedSecret(seed)) {
                return true;
            }
        }
        return false;
    }

    // ------------------------------------------------------------------ create / join / resume

    /**
     * A new room; its creator takes seat 0. seats: 2 to Room.MAX_SEATS (null = 2), more than two not in
     * Constructed and Tiny Leaders (phase 050). Against the AI every other seat is an AI player: the first gets aiDeckText
     * (null = Forge's choice for the mode), the others Forge's choice.
     */
    Membership create(
            String playerName, String opponent, String aiDeckText, String aiLevel, String mode, Integer seats) {
        if (!Seat.HUMAN.equals(opponent) && !Seat.AI.equals(opponent)) {
            throw new RoomException("bad_message", "opponent must be \"human\" or \"ai\".");
        }
        GameType type;
        try {
            type = GameModes.gameType(mode);
        } catch (IllegalArgumentException e) {
            throw new RoomException("bad_message", e.getMessage());
        }
        int seatCount = seats == null ? 2 : seats;
        if (seatCount < 2 || seatCount > Room.MAX_SEATS) {
            throw new RoomException("bad_seats", "A room has 2 to " + Room.MAX_SEATS + " seats.");
        }
        if (seatCount > 2 && !GameModes.allowsMultiplayer(type)) {
            throw new RoomException("bad_seats", "Constructed and Tiny Leaders rooms have two seats.");
        }
        String aiProfile = AiLevels.profileOf(aiLevel);
        List<Deck> decks = new ArrayList<>();
        if (Seat.AI.equals(opponent)) {
            for (int i = 1; i < seatCount; i++) {
                decks.add(aiDecks.choose(i == 1 ? aiDeckText : null, type));
            }
        }
        Room room = newRoom(opponent, seatCount, aiProfile, type);
        for (int i = 0; i < decks.size(); i++) {
            room.seatAi(i + 1, decks.get(i), AiNames.forDeck(decks.get(i), random));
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
        Room room = newRoom(Seat.AI, 2, AiLevels.FORGE_DEFAULT, GameType.Constructed);
        room.configurePuzzle(puzzle);
        room.seatAi(
                new Deck(),
                Puzzles.TUTORIAL_ID.equals(puzzleId) ? "Tutorial (AI)" : "Puzzle (AI)",
                AiLevels.FORGE_DEFAULT);
        Membership m = takeSeat(room, playerName);
        room.presetDeck(m.seat(), new Deck());
        return m;
    }

    /**
     * The test scenario of this gateway (phase 059, FT_START_STATE with FT_SCENARIO_GUIDE), null otherwise. Read on each call, so
     * an edited guide shows without a restart.
     */
    ScenarioInfo scenario() {
        return settings.startState() == null || !settings.scenarioGuide()
                ? null
                : ScenarioGuide.read(settings.startState());
    }

    /** True when players may choose a test scenario from a list (phase 066, FT_SCENARIO_DIR). */
    boolean offersScenarios() {
        return settings.scenarioDir() != null;
    }

    List<ScenarioInfo> scenarios() {
        if (!offersScenarios()) {
            throw new RoomException("no_scenario", "This gateway offers no test scenarios.");
        }
        return ScenarioFiles.list(settings.scenarioDir());
    }

    /**
     * A scenario room (phase 059): like a puzzle room, the player against Forge's AI with empty decks, because the
     * start state sets every zone. The room starts at once. name = one of scenarios() (phase 066), null = scenario().
     */
    Membership startScenario(String playerName, String name) {
        Path file = null;
        if (name != null) {
            file = offersScenarios() ? ScenarioFiles.find(settings.scenarioDir(), name) : null;
        } else if (scenario() != null) {
            file = settings.startState();
        }
        if (file == null) {
            throw new RoomException(
                    "no_scenario",
                    name == null
                            ? "This gateway runs no test scenario."
                            : "This gateway has no test scenario " + name + ".");
        }
        GameType mode;
        try {
            mode = GameModes.gameType(ScenarioGuide.mode(file));
        } catch (IllegalArgumentException | IOException e) {
            throw new RoomException("no_scenario", "The test scenario cannot be read: " + e.getMessage());
        }
        // In Momir Basic and MoJhoSto the avatars come from the deck, not from the state file.
        boolean fixedDeck = GameModes.hasFixedDeck(mode);
        Room room = newRoom(Seat.AI, 2, AiLevels.FORGE_DEFAULT, mode);
        room.configureScenario(file);
        room.seatAi(fixedDeck ? GameModes.fixedDeck(mode) : new Deck(), "Scenario (AI)", AiLevels.FORGE_DEFAULT);
        Membership m = takeSeat(room, playerName);
        room.presetDeck(m.seat(), fixedDeck ? GameModes.fixedDeck(mode) : new Deck());
        return m;
    }

    /**
     * The host fills the room's free seats with Forge's AI (phase 050), each with Forge's choice of deck for the room's
     * mode. The decks are built outside the room's lock (Forge may take a moment); starts the game if all are ready.
     */
    void fillWithAi(Room room, Seat host) {
        if (host.index != 0) {
            throw new RoomException("not_host", "Only the player who created the room can fill seats with the AI.");
        }
        int free = room.freeSeats();
        if (free == 0) {
            throw new RoomException("no_free_seat", "Every seat is taken.");
        }
        List<Deck> decks = new ArrayList<>();
        List<String> names = new ArrayList<>();
        for (int i = 0; i < free; i++) {
            Deck deck = aiDecks.choose(null, room.mode());
            decks.add(deck);
            names.add(AiNames.forDeck(deck, random));
        }
        if (room.fillWithAi(host, decks, names)) {
            room.startGameInBackground();
        }
    }

    private synchronized Room newRoom(String opponent, int seatCount, String aiProfile, GameType mode) {
        if (rooms.size() >= settings.maxRooms()) {
            throw new RoomException("too_many_rooms", "The gateway has no room left. Try again later.");
        }
        Room room = new Room(freeCode(), opponent, seatCount, aiProfile, mode, settings, timers, images);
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
        Room room = newRoom(b == null ? Seat.AI : Seat.HUMAN, 2, AiLevels.FORGE_DEFAULT, GameType.Constructed);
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

    DraftMembership createDraft(ClientMessage.CreateDraft message) {
        DraftOptions options = DraftOptions.of(message, draftSettings);
        DraftPod pod;
        synchronized (this) {
            if (drafts.size() >= draftSettings.maxDrafts()) {
                throw new RoomException("too_many_drafts", "The gateway has no draft left. Try again later.");
            }
            pod = new DraftPod(freeCode(), options, settings, draftSettings, timers, images, this);
            drafts.put(pod.code, pod);
        }
        return takeDraftSeat(pod, message.playerName());
    }

    DraftMembership joinDraft(String code, String playerName) {
        DraftPod pod = drafts.get(normalizeCode(code));
        if (pod == null) {
            throw new RoomException("draft_not_found", "No free seat in a draft with this code.");
        }
        return takeDraftSeat(pod, playerName);
    }

    DraftMembership resumeDraft(String token) {
        DraftPlace place = draftTokens.find(token);
        if (place == null) {
            throw new RoomException("invalid_draft_token", "This draft session is no longer valid.");
        }
        return new DraftMembership(place.pod(), place.seat(), token);
    }

    void leaveDraft(DraftPod pod, DraftSeat seat) {
        draftTokens.forget(pod.leave(seat));
    }

    private DraftMembership takeDraftSeat(DraftPod pod, String playerName) {
        String token = SeatTokens.newToken();
        String tokenHash = SeatTokens.hash(token);
        DraftSeat seat = pod.takeSeat(playerName, tokenHash);
        draftTokens.put(tokenHash, new DraftPlace(pod, seat));
        return new DraftMembership(pod, seat, token);
    }

    private void forget(DraftPod pod) {
        drafts.remove(pod.code, pod);
        pod.close().forEach(draftTokens::forget);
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

    /** Watch the room with this code (phase 051); any phase. Same answer as join for an unknown code. */
    Room watch(String code, String playerName, Session session, java.util.function.Consumer<Spectator> entered) {
        Room room = rooms.get(normalizeCode(code));
        if (room == null) {
            throw new RoomException("room_not_found", "No room with this code.");
        }
        entered.accept(room.watch(playerName, session));
        return room;
    }

    /** Finds the seat a token was issued for, or throws invalid_token. */
    Membership resume(String token) {
        Place place = tokens.find(token);
        if (place == null) {
            throw new RoomException("invalid_token", "This session is no longer valid.");
        }
        return new Membership(place.room(), place.seat(), token);
    }

    /** The seat's player left: the token stops working. */
    void leave(Room room, Seat seat) {
        tokens.forget(room.leave(seat));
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
        String token = SeatTokens.newToken();
        String tokenHash = SeatTokens.hash(token);
        Seat seat = room.takeSeat(playerName, tokenHash);
        tokens.put(tokenHash, new Place(room, seat));
        return new Membership(room, seat, token);
    }

    private void forget(Room room) {
        rooms.remove(room.code, room);
        room.close().forEach(tokens::forget);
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

    /** For tests: the token hashes currently known (never the tokens themselves). */
    List<String> knownTokenHashes() {
        return tokens.hashes();
    }
}
