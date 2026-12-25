package forgetable.gateway.server;

import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameEndReason;
import forge.game.GameRules;
import forge.game.GameState;
import forge.game.GameType;
import forge.game.GameView;
import forge.game.Match;
import forge.game.player.Player;
import forge.game.player.RegisteredPlayer;
import forge.gamemodes.match.DrawOfferCoordinator;
import forge.gamemodes.match.HostedMatch;
import forge.gui.interfaces.IGuiGame;
import forge.player.GamePlayerUtil;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.deck.GameModes;
import forgetable.gateway.forge.BoardGuard;
import forgetable.gateway.forge.GuardedAi;
import forgetable.gateway.forge.InputGate;
import forgetable.gateway.forge.MatchScores;
import forgetable.gateway.forge.Puzzles;
import forgetable.gateway.forge.SpectatorFeed;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.PuzzleInfo;
import forgetable.gateway.protocol.ScenarioInfo;
import forgetable.gateway.protocol.SeatBackground;
import forgetable.gateway.protocol.SeatState;
import forgetable.gateway.protocol.ServerMessage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * One match, from lobby to game over. Two seats, or 2 to 4 in Commander, Brawl and Oathbreaker (phase 050).
 *
 * Locking: every method that reads or changes seats is "synchronized" (only one thread at a time
 * may run any of them on the same room). Calls into Forge that may take long or call back into
 * us (starting the match, conceding) run outside the lock or on a seat's action thread.
 *
 * Order of the locks: pod, registry, room, then a seat's order of messages (JsonGuiRemote.order), then the spectators'
 * feed. Whoever holds a later one never asks for an earlier one.
 */
final class Room {

    /** Shape of a card back id (phase 045): short, safe to put into a CSS class name. */
    static final Pattern CARD_BACK = Pattern.compile("[a-z0-9-]{1,32}");

    enum Phase {
        LOBBY("lobby"),
        PLAYING("playing"),
        FINISHED("finished");

        final String json;

        Phase(String json) {
            this.json = json;
        }
    }

    /**
     * Told once when a match of a draft or sealed pod ends (phase 012): games won by seat 0 and seat 1,
     * and the winning seat (null = nobody). Called on the timer thread, outside the room's lock.
     */
    interface ResultListener {
        void matchOver(int winsSeat0, int winsSeat1, Integer winnerSeat);
    }

    final String code;
    private final GatewaySettings settings;
    private final ScheduledExecutorService timers;
    /** Card image ids for the states; null = images switched off. */
    private final ImageRegistry images;

    /** Most seats a room can have (phase 050: Commander, Brawl and Oathbreaker with up to four players). */
    static final int MAX_SEATS = 4;

    /** Seat 0 is the creator (the host); length 2 to MAX_SEATS. */
    private final Seat[] seats;
    /** Forge's AI profile of every AI seat (AiLevels), as chosen when the room was created. */
    private String aiProfile;

    private Phase phase = Phase.LOBBY;
    private long lastActivityMillis = System.currentTimeMillis();
    private long finishedAtMillis;
    /** Forge's game type and games per match; pods (phase 012) play limited matches of up to three games. */
    private GameType gameType = GameType.Constructed;
    /**
     * The room's mode as Forge's game type: Constructed, Commander (phase 039), Brawl (phase 040), Oathbreaker or Tiny
     * Leaders (phase 043), where every deck needs a commander and passes Forge's check for that format; Momir Basic or
     * MoJhoSto (phase 073), where Forge builds the decks.
     */
    private final GameType mode;

    private int bestOf = 1;
    private ResultListener resultListener;
    /** The Forge puzzle this room plays (phase 053), null for normal games. */
    private PuzzleInfo puzzle;
    /** The start-state file every game of this room begins with: FT_START_STATE, or the scenario chosen; null = none. */
    private Path startState;
    /** Whether the room shows the guide of startState at the table. */
    private boolean scenarioGuide;

    /**
     * Forge's puzzle goal goes to the player whose lobby player is Forge's single "GUI player" (Puzzle.addGoalEnforcement
     * looks for it), so a puzzle room seats its human as that player. The lobby player's name is global; this lock
     * keeps two puzzle rooms from naming it at the same time while Forge creates the players.
     */
    private static final Object GUI_PLAYER_LOCK = new Object();

    /** For tests: runs on the start thread before Forge sets the game up, when everybody is ready but nothing exists yet. */
    volatile Runnable beforeStart = () -> {};

    /** Forge has the game, so a player can concede. Until then leave() and detach() only note who is gone. */
    private boolean gameStarted;

    private HostedMatch hostedMatch;
    /** Seat that left the match early (it loses the match); null = nobody. */
    private Integer quitter;
    /** Between the seats' actions and Forge's game thread; one per room, because there is one game thread. */
    private final InputGate inputGate = new InputGate();
    /** People watching (phase 051); a list several threads may read while one changes it. */
    private final List<Spectator> spectators = new CopyOnWriteArrayList<>();
    /** What spectators see, read from seat 0's GUI; null before the match starts. */
    private volatile SpectatorFeed spectatorFeed;
    /** Set when the current game ended because of its huge board (BoardGuard), for whoever connects afterwards. */
    private volatile ServerMessage.BoardLimit boardLimit;

    Room(
            String code,
            String opponentKind,
            int seatCount,
            String aiProfile,
            GameType mode,
            GatewaySettings settings,
            ScheduledExecutorService timers,
            ImageRegistry images) {
        this.code = code;
        this.mode = mode;
        gameType = mode;
        this.aiProfile = aiProfile;
        this.settings = settings;
        this.startState = settings.startState();
        this.scenarioGuide = settings.scenarioGuide();
        this.images = images;
        this.timers = timers;
        seats = new Seat[seatCount];
        seats[0] = new Seat(this, 0, Seat.HUMAN);
        for (int i = 1; i < seatCount; i++) {
            seats[i] = new Seat(this, i, opponentKind);
        }
    }

    // ------------------------------------------------------------------ lobby

    /**
     * Fills seat 1 with the AI and its deck (draft matches, phase 010: name "AI 3"). Profile: how Forge's AI plays, see
     * AiLevels.
     */
    synchronized void seatAi(Deck aiDeck, String name, String profile) {
        aiProfile = profile;
        seatAi(seats[1], aiDeck, name);
    }

    /** An AI seat of a vs AI room gets its deck. Name: see AiNames; made unique within the room. */
    synchronized void seatAi(int index, Deck aiDeck, String name) {
        seatAi(seats[index], aiDeck, name);
    }

    private void seatAi(Seat ai, Deck aiDeck, String name) {
        ai.kind = Seat.AI;
        ai.name = uniqueName(name);
        ai.deck = aiDeck;
        ai.ready = true;
    }

    /** Number of seats; the room's view lists them all. */
    int seatCount() {
        return seats.length;
    }

    /** Human seats nobody has taken yet: what "fill with AI" would fill. */
    synchronized int freeSeats() {
        int free = 0;
        for (Seat s : seats) {
            free += s.isHuman() && !s.isTaken() ? 1 : 0;
        }
        return free;
    }

    /**
     * The host fills every still-free seat with Forge's AI (phase 050, like a draft pod's AI drafters). names and decks
     * are one per free seat as freeSeats() counted them; if someone took a seat in between, the extra ones are dropped.
     * Returns true if this made every seat ready: the caller then starts the game (outside the lock).
     */
    synchronized boolean fillWithAi(Seat host, List<Deck> decks, List<String> names) {
        requireLobby();
        if (host.index != 0) {
            throw new RoomException("not_host", "Only the player who created the room can fill seats with the AI.");
        }
        int next = 0;
        for (Seat s : seats) {
            if (s.isHuman() && !s.isTaken() && next < decks.size()) {
                seatAi(s, decks.get(next), names.get(next));
                next++;
            }
        }
        touch();
        return checkAllReady();
    }

    /**
     * Matches of a draft or sealed pod (phase 012): Forge's limited game type (sideboarding between games),
     * games per match, and who to tell the result.
     */
    synchronized void configureMatch(GameType type, int bestOf, ResultListener listener) {
        requireLobby();
        this.gameType = type;
        this.bestOf = bestOf;
        this.resultListener = listener;
    }

    /** Puzzle rooms (phase 053): every game starts from Forge's puzzle instead of shuffled decks. */
    synchronized void configurePuzzle(PuzzleInfo puzzle) {
        requireLobby();
        this.puzzle = puzzle;
    }

    /** Scenario rooms (phase 066): every game starts from this start-state file, with its guide at the table. */
    synchronized void configureScenario(Path file) {
        requireLobby();
        this.startState = file;
        this.scenarioGuide = true;
    }

    /** Draft matches (phase 010): the deck was built in the draft and counts as confirmed. */
    synchronized void presetDeck(Seat seat, Deck deck) {
        requireLobby();
        seat.deck = deck;
        seat.ready = true;
    }

    /** Takes the first free human seat. Names are made unique within the room (Forge tells players apart by name). */
    synchronized Seat takeSeat(String playerName, String tokenHash) {
        for (Seat s : seats) {
            if (s.isHuman() && !s.isTaken()) {
                if (phase != Phase.LOBBY) {
                    break;
                }
                s.name = uniqueName(playerName);
                s.tokenHash = tokenHash;
                if (GameModes.hasFixedDeck(mode)) {
                    s.deck = GameModes.fixedDeck(mode);
                }
                touch();
                return s;
            }
        }
        throw new RoomException("room_not_found", "No free seat in a room with this code.");
    }

    boolean isCommander() {
        return mode == GameType.Commander;
    }

    synchronized ServerMessage.DeckResult setDeck(Seat seat, String deckText) {
        requireLobby();
        touch();
        if (GameModes.hasFixedDeck(mode)) {
            // Forge built the deck when the seat was taken. Someone joining by code learns the mode only afterwards and
            // has sent their deck already, so the text is ignored instead of refused.
            return new ServerMessage.DeckResult(true, GameModes.cardCount(seat.deck), null);
        }
        Deck deck;
        try {
            deck = ForgeDecks.fromClientText(seat.name, deckText);
        } catch (IllegalArgumentException e) {
            seat.deck = null;
            seat.ready = false;
            broadcastRoom();
            return new ServerMessage.DeckResult(false, 0, e.getMessage());
        }
        int count = GameModes.cardCount(deck);
        String modeProblem = count == 0 ? null : GameModes.deckProblem(deck, mode);
        if (modeProblem != null) {
            seat.deck = null;
            seat.ready = false;
            broadcastRoom();
            return new ServerMessage.DeckResult(false, 0, modeProblem);
        }
        if (count == 0) {
            seat.deck = null;
            seat.ready = false;
            broadcastRoom();
            return new ServerMessage.DeckResult(false, 0, "The deck is empty.");
        }
        seat.deck = deck;
        seat.ready = false; // a changed deck has to be confirmed again
        broadcastRoom();
        return new ServerMessage.DeckResult(true, count, null);
    }

    /**
     * The card back a player chose (phase 045); allowed in the lobby and during the game. Only the shape of the id is
     * checked: the client knows the designs and draws an unknown one as its default back.
     */
    synchronized void setCardBack(Seat seat, String cardBack) {
        if (cardBack == null || !CARD_BACK.matcher(cardBack).matches()) {
            throw new RoomException("bad_card_back", "A card back is 1 to 32 lower-case letters, digits or dashes.");
        }
        touch();
        seat.cardBack = cardBack;
        broadcastRoom();
    }

    /**
     * The table background a player chose (phase 047); allowed in the lobby and during the game. As with the card
     * back only the shape of the ids is checked.
     */
    synchronized void setBackground(Seat seat, String style, String motif) {
        if (style == null
                || motif == null
                || !CARD_BACK.matcher(style).matches()
                || !CARD_BACK.matcher(motif).matches()) {
            throw new RoomException(
                    "bad_background", "Style and motif are 1 to 32 lower-case letters, digits or dashes each.");
        }
        touch();
        seat.background = new SeatBackground(style, motif);
        broadcastRoom();
    }

    /** Returns true if this made every seat ready: the caller then starts the game (outside the lock). */
    synchronized boolean setReady(Seat seat, boolean ready) {
        requireLobby();
        touch();
        if (ready && seat.deck == null) {
            throw new RoomException("no_deck", "Set a valid deck first.");
        }
        seat.ready = ready;
        return checkAllReady();
    }

    /** Starts the game phase once every seat is taken, has a deck and is ready; tells everyone the room's state. */
    private boolean checkAllReady() {
        boolean all = true;
        for (Seat s : seats) {
            all &= s.isTaken() && s.ready && s.deck != null;
        }
        if (all) {
            phase = Phase.PLAYING;
        }
        broadcastRoom();
        return all;
    }

    // ------------------------------------------------------------------ game

    /** Starts the match on its own short-lived thread, so the WebSocket thread is not held up by Forge. */
    void startGameInBackground() {
        Thread t = new Thread(
                () -> {
                    try {
                        beforeStart.run();
                        startGame();
                        catchUpWithSeats();
                    } catch (Throwable e) {
                        // Throwable, not Exception: it also covers Java's "Error" (e.g. OutOfMemoryError), a separate
                        // family of failures that "catch (RuntimeException e)" lets through.
                        startFailed(e);
                    }
                },
                "room-start-" + code);
        t.setDaemon(true);
        t.start();
    }

    /**
     * The game did not start: the room is over, so that it is removed after the usual time, and the threads of its seats
     * end now. The players keep their seats until they leave. A pod gets no result: nothing was played.
     */
    private synchronized void startFailed(Throwable cause) {
        if (phase != Phase.PLAYING) {
            return; // closed or over in the meantime
        }
        phase = Phase.FINISHED;
        finishedAtMillis = System.currentTimeMillis();
        resultListener = null;
        System.err.println("room " + code + ": the game could not be started:");
        cause.printStackTrace();
        for (Seat s : seats) {
            s.shutdown();
        }
        broadcastRoom();
        ServerMessage message = new ServerMessage.ProtocolError(
                "start_failed", "The game could not be started. Leave the room and try again.");
        for (Seat s : seats) {
            s.send(message);
        }
        for (Spectator sp : spectators) {
            sp.connection.send(message);
        }
        endRunningGame(); // in case Forge had begun already
    }

    /**
     * Forge has the game now. Somebody may have left or lost the connection while it was being set up, when there was
     * nothing to concede yet: done now.
     */
    private synchronized void catchUpWithSeats() {
        gameStarted = true;
        for (Seat s : seats) {
            if (phase != Phase.PLAYING) {
                return; // over already
            }
            if (!s.isHuman()) {
                continue;
            }
            if (s.tokenHash == null) {
                quitMatch(s); // left: only leave() takes a player's token away
            } else if (s.connection() == null) {
                startGrace(s);
            }
        }
    }

    /** Builds the Forge match: one ProtocolGuiGame per human, the AI as Forge AI player. */
    private void startGame() {
        List<RegisteredPlayer> players = new ArrayList<>();
        Map<RegisteredPlayer, IGuiGame> guis = new HashMap<>();
        GameRules rules;
        HostedMatch match = new HostedMatch();
        // Tests and visual checks: the game starts from a fixed board (FT_START_STATE) instead of shuffled decks.
        final GameState start;
        GameType type;
        int handSize = 0; // Forge's usual starting hand, noted for a start state
        synchronized (this) {
            if (puzzle != null) {
                // A Forge Puzzle is a game state that also adds Forge's goal card and turn limit when applied.
                start = Puzzles.load(puzzle.id());
            } else {
                start = startState == null ? null : loadStartState(startState);
            }
            // Forge's game type Puzzle skips the mulligan and lets seat 0 begin, like Forge's own puzzle mode.
            type = start == null ? gameType : GameType.Puzzle;
            for (Seat s : seats) {
                // forVariants puts the deck's commanders (and an Oathbreaker deck's signature spell) into the command
                // zone and sets Forge's starting life: Commander 40, Brawl 25 with two players, Tiny Leaders 25,
                // Oathbreaker 20; as Forge's own lobby does. In Momir Basic and MoJhoSto it does the same for the
                // deck's
                // avatars, whose printed numbers change life and hand size (24 and 7, 19 and 9).
                RegisteredPlayer rp = GameModes.isCommanderType(type) || GameModes.hasFixedDeck(type)
                        ? RegisteredPlayer.forVariants(seats.length, EnumSet.of(type), s.deck, null, false, null, null)
                        : new RegisteredPlayer(s.deck);
                if (start != null) {
                    if (GameModes.hasFixedDeck(mode)) {
                        rp.assignVanguardAvatar(); // the type here is Puzzle, so forVariants was not used
                    }
                    handSize = rp.getStartingHand();
                    rp.setStartingHand(0); // the state file decides every zone
                }
                if (s.isHuman() && puzzle != null) {
                    rp.setPlayer(GamePlayerUtil.getGuiPlayer()); // named below, see GUI_PLAYER_LOCK
                    guis.put(
                            rp,
                            s.createGui(
                                    Duration.ofSeconds(settings.replyTimeoutSeconds()),
                                    Duration.ofMillis(settings.tipTimeoutMs()),
                                    images));
                } else if (s.isHuman()) {
                    rp.setPlayer(GamePlayerUtil.getGuiPlayer(s.name, 0, 0, false));
                    guis.put(
                            rp,
                            s.createGui(
                                    Duration.ofSeconds(settings.replyTimeoutSeconds()),
                                    Duration.ofMillis(settings.tipTimeoutMs()),
                                    images));
                } else {
                    rp.setPlayer(
                            GuardedAi.create(s.name, 1, aiProfile, settings.maxPermanents(), settings.maxCounters()));
                }
                players.add(rp);
            }
            // Spectators watch through seat 0, always a human: its GUI holds the game view (SpectatorFeed).
            spectatorFeed = new SpectatorFeed(seats[0].gui(), images);
            rules = new GameRules(type);
            rules.setAppliedVariants(EnumSet.of(type));
            rules.setGamesPerMatch(bestOf);
            // Between the games of a match Forge's AI swaps cards against the deck its opponent played, as in Forge's
            // own matches (HostedMatch.getDefaultRules). It names the swaps in the game log.
            rules.setAISideboardingEnabled(true);
            hostedMatch = match;
        }
        // A player who quits the match (Forge's NextGameDecision.QUIT) ends it without another game over.
        match.setOnMatchOver(this::onGameOver);
        // Runs on Forge's game thread when a game has ended (after its outcome and last events).
        match.setEndGameHook(() -> gameThreadDone(match));
        // Runs on Forge's game thread when the first turn is set up, before anyone has priority; at its end the hook
        // plays the game itself, so that BoardGuard can end one with an endless board. For a start state this is
        // also the moment to apply it (as in Forge's puzzle mode): called from any other thread, applyToGame would
        // only queue the change on that thread. Forge also takes the starting hand of 0 as maximum hand size; like
        // Forge's puzzle mode (Puzzle.setupMaxPlayerHandSize) the hand size goes back to its usual value afterwards.
        int maxHand = handSize;
        match.setStartGameHook(() -> {
            Game game = match.getGame();
            boardLimit = null;
            if (start != null) {
                try {
                    applyStartState(start, game, maxHand);
                } catch (RuntimeException | Error e) {
                    // On another thread: this one is Forge's game thread and must not wait for the room's lock.
                    timers.execute(() -> startFailed(e));
                    throw e;
                }
            }
            BoardGuard.play(game, settings.maxPermanents(), settings.maxCounters(), this::sendBoardLimit);
        });
        // HostedMatch wires each GUI to its human's PlayerControllerHuman and runs the game on its own thread.
        // With several games per match it waits between games for every human's "next game" (Seat.nextGame).
        if (puzzle == null) {
            match.startMatch(rules, EnumSet.of(type), players, guis, null);
            return;
        }
        synchronized (GUI_PLAYER_LOCK) {
            // startMatch creates the players (and copies this name) before it hands the game to its own thread.
            GamePlayerUtil.getGuiPlayer().setName(seats[0].name);
            match.startMatch(rules, EnumSet.of(type), players, guis, null);
        }
    }

    /** Game thread: puts the board of a start-state file or puzzle on the table (see startGame). */
    private void applyStartState(GameState start, Game game, int maxHand) {
        start.applyToGame(game);
        for (Player p : game.getPlayers()) {
            if (GameModes.hasFixedDeck(mode)) {
                // applyToGame empties the command zone, and a state file cannot name avatars: Forge looks its
                // cards up without the Vanguard ones. So Forge puts them there again.
                p.initVariantsZones(p.getRegisteredPlayer());
            }
            p.setStartingHandSize(maxHand);
            p.setMaxHandSize(maxHand);
        }
        // After its hook Forge lets the first player act in this very step; the only public way to say so.
        game.getPhaseHandler().onStackResolved();
    }

    /** Reads a Forge game-state file (the format of Forge's puzzles). */
    private static GameState loadStartState(Path file) {
        try {
            GameState state = new GameState();
            // Forge's parser fails on empty lines; they help to read the file, so they are dropped here.
            state.parse(Files.readAllLines(file).stream()
                    .filter(line -> !line.isBlank())
                    .toList());
            return state;
        } catch (IOException e) {
            throw new UncheckedIOException("cannot read the start state " + file, e);
        }
    }

    /**
     * Forge's game thread, right after a game ended: sends the game's last events itself (Forge would do so
     * next, as the last thing on that thread), then lets a waiting "next game" or quit through (InputGate).
     * Not synchronized: the room's lock may be held by a thread that waits for this one.
     */
    private void gameThreadDone(HostedMatch match) {
        GameView game = match.getGameView();
        for (Seat s : seats) {
            s.flushGameEvents();
        }
        if (game != null) {
            inputGate.gameEnded(game);
        }
    }

    InputGate inputGate() {
        return inputGate;
    }

    /** How long a concede or "next game" waits for Forge's game thread (FT_GAME_THREAD_WAIT_SECONDS). */
    Duration gameThreadWait() {
        return Duration.ofSeconds(settings.gameThreadWaitSeconds());
    }

    /** A game ended. The room is finished when the match is (single game, match decided, or a player left). */
    synchronized void onGameOver() {
        if (phase != Phase.PLAYING) {
            return;
        }
        Match match = hostedMatch == null ? null : hostedMatch.getMatch();
        if (bestOf <= 1 || quitter != null || match == null || match.isMatchOver()) {
            finish();
        }
    }

    /** Between the games of a match: this player is ready for the next game. */
    synchronized void nextGame(Seat seat) {
        if (phase != Phase.PLAYING || bestOf <= 1) {
            throw new RoomException("no_next_game", "There is no next game in this room.");
        }
        seat.nextGame();
    }

    /**
     * Game thread (BoardGuard): warning or end of a game with a huge board, to players and spectators. Not
     * synchronized, like watchedSeatSent.
     */
    private void sendBoardLimit(ServerMessage.BoardLimit message) {
        if (message.reached()) {
            boardLimit = message;
        }
        for (Seat s : seats) {
            s.send(message);
        }
        for (Spectator sp : spectators) {
            sp.connection.send(message);
        }
    }

    /** Ends the room and tells the pod the result (games from Forge's match; a player who left loses). */
    private void finish() {
        if (phase == Phase.PLAYING) {
            phase = Phase.FINISHED;
            finishedAtMillis = System.currentTimeMillis();
            for (Seat s : seats) {
                if (s.graceTimer != null) {
                    s.graceTimer.cancel(false);
                    s.graceTimer = null;
                }
            }
            broadcastRoom();
            reportResult();
        }
    }

    /** Sends to everyone in the room except this seat. */
    void tellOthers(Seat from, ServerMessage message) {
        for (Seat s : seats) {
            if (s != from) {
                s.send(message);
            }
        }
    }

    private void reportResult() {
        ResultListener listener = resultListener;
        if (listener == null) {
            return;
        }
        resultListener = null;
        Match match = hostedMatch == null ? null : hostedMatch.getMatch();
        int wins0 = match == null ? 0 : MatchScores.winsOf(match, seats[0].name);
        int wins1 = match == null ? 0 : MatchScores.winsOf(match, seats[1].name);
        Integer winner;
        if (quitter != null) {
            winner = 1 - quitter;
        } else if (match != null && match.getWinner() != null) {
            String name = match.getWinner().getPlayer().getName();
            winner = name.equals(seats[0].name)
                    ? Integer.valueOf(0)
                    : name.equals(seats[1].name) ? Integer.valueOf(1) : null;
        } else {
            winner = null;
        }
        // Outside this lock: the pod takes its own lock, and pods call rooms while holding theirs.
        timers.execute(() -> listener.matchOver(wins0, wins1, winner));
    }

    /**
     * The player gives up the whole match (left the room, or did not come back in time). A single game
     * is conceded; in a match of several games the game is conceded and the match quit (Forge's
     * NextGameDecision.QUIT), so the opponent does not wait for a next game that never comes.
     */
    private void quitMatch(Seat seat) {
        if (bestOf <= 1) {
            seat.concede();
            return;
        }
        if (quitter == null) {
            quitter = seat.index;
        }
        GameView game = hostedMatch == null ? null : hostedMatch.getGameView();
        seat.quitMatch();
        if (game == null || game.isGameOver()) {
            finish(); // between games: no game over is coming
        }
    }

    void cancelOpenRequests() {
        for (Seat s : seats) {
            s.cancelOpenRequests();
        }
    }

    // ------------------------------------------------------------------ connections

    /** A browser (new or reconnecting) takes over this seat. A previous connection is replaced. */
    synchronized void attach(Seat seat, Session session, String token) {
        Session old = seat.connection();
        seat.setConnection(session);
        if (old != null && old != session) {
            old.replaced();
        }
        if (seat.graceTimer != null) {
            seat.graceTimer.cancel(false);
            seat.graceTimer = null;
        }
        touch();
        session.send(new ServerMessage.Joined(code, seat.index, token));
        broadcastRoom();
        if (boardLimit != null) {
            session.send(boardLimit); // before gameOver, as during the game
        }
        seat.resync();
    }

    /** The seat's browser connection closed. During a game the seat waits for a resume, then concedes. */
    synchronized void detach(Seat seat, Session session) {
        if (seat.connection() != session) {
            return; // already replaced by a newer connection
        }
        seat.setConnection(null);
        if (phase == Phase.PLAYING && gameStarted) {
            startGrace(seat);
        }
        broadcastRoom();
    }

    private void startGrace(Seat seat) {
        seat.graceTimer = timers.schedule(() -> graceExpired(seat), settings.reconnectGraceSeconds(), TimeUnit.SECONDS);
    }

    private synchronized void graceExpired(Seat seat) {
        seat.graceTimer = null;
        if (phase == Phase.PLAYING && seat.connection() == null) {
            quitMatch(seat);
        }
    }

    /**
     * The player gives up the seat. Lobby: the seat becomes free again. Game: Forge concedes for them.
     * Returns the token hash that is no longer valid.
     */
    synchronized String leave(Seat seat) {
        String hash = seat.tokenHash;
        seat.setConnection(null);
        seat.tokenHash = null;
        if (phase == Phase.LOBBY) {
            seat.name = null;
            seat.deck = null;
            seat.cardBack = null;
            seat.background = null;
            seat.ready = false;
        } else if (phase == Phase.PLAYING && gameStarted) {
            quitMatch(seat);
        }
        touch();
        broadcastRoom();
        return hash;
    }

    // ------------------------------------------------------------------ cleanup

    /** True if the registry should remove this room now. */
    synchronized boolean isExpired(long nowMillis) {
        return switch (phase) {
            case LOBBY ->
                nowMillis - lastActivityMillis > settings.roomIdleTimeoutSeconds() * 1000L || !anyHumanTaken();
            case PLAYING -> false; // ends by itself: disconnected players concede after the grace period
            case FINISHED -> nowMillis - finishedAtMillis > settings.roomFinishedTtlSeconds() * 1000L;
        };
    }

    /** Room removed: tells connected players, releases Forge threads. Returns the token hashes to forget. */
    synchronized List<String> close() {
        phase = Phase.FINISHED; // a game still being started must not wait for its players any more
        List<String> hashes = new ArrayList<>();
        for (Seat s : seats) {
            if (s.tokenHash != null) {
                hashes.add(s.tokenHash);
            }
            Session c = s.connection();
            if (c != null) {
                c.send(new ServerMessage.ProtocolError("room_closed", "The room was closed."));
                c.leftRoom();
                s.setConnection(null);
            }
            s.shutdown();
        }
        for (Spectator sp : spectators) {
            sp.connection.send(new ServerMessage.ProtocolError("room_closed", "The room was closed."));
            sp.connection.leftRoom();
        }
        spectators.clear();
        endRunningGame();
        return hashes;
    }

    /**
     * A game still running when its room goes (server shutdown) would go on without it: with three or four players,
     * once every human is out, only Forge's AI players are left and play to the end on their own. In the test JVM
     * such a game drew random numbers during later tests, and Forge drops a player's undo history when it sees
     * random draws between two prompts (ScenarioStackTest.undoAManaAbility, CI run 50795259353). Ended the way
     * Forge's own client does when the last human leaves after losing (AbstractGuiGame.concede): on the game thread,
     * then every waiting input released.
     */
    private void endRunningGame() {
        Game game = hostedMatch == null ? null : hostedMatch.getGame();
        if (game == null || game.isGameOver()) {
            return;
        }
        game.getAction().invoke(() -> {
            game.setGameOver(GameEndReason.AllHumansLost);
            DrawOfferCoordinator.releaseInputQueues(game);
        });
    }

    // ------------------------------------------------------------------ helpers

    synchronized ServerMessage.Room view() {
        List<SeatState> list = new ArrayList<>();
        for (Seat s : seats) {
            list.add(s.view());
        }
        List<String> watching = new ArrayList<>();
        for (Spectator sp : spectators) {
            watching.add(sp.name);
        }
        return new ServerMessage.Room(code, phase.json, list, GameModes.modeOf(mode), puzzle, watching, scenario());
    }

    /**
     * The test scenario this room plays (phase 059): the guide of the start-state file, read each time so an edited
     * guide shows without a restart. Null for normal games, puzzles and a plain FT_START_STATE without its guide.
     */
    private ScenarioInfo scenario() {
        return puzzle != null || startState == null || !scenarioGuide ? null : ScenarioGuide.read(startState);
    }

    GameType mode() {
        return mode;
    }

    synchronized Phase phase() {
        return phase;
    }

    private void broadcastRoom() {
        ServerMessage.Room view = view();
        for (Seat s : seats) {
            s.send(view);
        }
        for (Spectator sp : spectators) {
            sp.connection.send(view);
        }
    }

    // ------------------------------------------------------------------ spectators (phase 051)

    /**
     * Somebody watches this room: in the lobby, during the game (they get the state at once) or after it. At most
     * FT_MAX_SPECTATORS per room; names are made unique among players and spectators.
     */
    synchronized Spectator watch(String name, Session session) {
        if (spectators.size() >= Config.maxSpectators()) {
            throw new RoomException("too_many_spectators", "This room has no place for another spectator.");
        }
        Spectator sp = new Spectator(uniqueName(name), session);
        spectators.add(sp);
        touch();
        session.send(new ServerMessage.Watching(code, sp.name));
        broadcastRoom();
        if (boardLimit != null) {
            session.send(boardLimit);
        }
        SpectatorFeed feed = spectatorFeed;
        if (feed != null) {
            synchronized (feed) { // see watchedSeatSent
                for (ServerMessage m : feed.all()) {
                    session.send(m);
                }
            }
        }
        return sp;
    }

    /** A spectator left or lost the connection. */
    synchronized void unwatch(Spectator sp) {
        if (spectators.remove(sp)) {
            broadcastRoom();
        }
    }

    /**
     * Seat 0 got a message from its game (game or seat thread): spectators get the same moment of the game as far as
     * every player may see it, and coin flips, dice rolls and flips onto the battlefield as they are (public). Not synchronized: Forge's threads must not wait
     * for the room's lock here; the feed and the list are safe for several threads.
     */
    void watchedSeatSent(ServerMessage message) {
        SpectatorFeed feed = spectatorFeed;
        if (feed == null || spectators.isEmpty()) {
            return;
        }
        // Made and sent in one piece, so that nobody who just came in gets an older state after a newer one. The feed's
        // own methods use the same lock.
        synchronized (feed) {
            List<ServerMessage> out;
            if (message instanceof ServerMessage.CoinFlip
                    || message instanceof ServerMessage.DiceRoll
                    || message instanceof ServerMessage.FlipOntoBattlefield) {
                out = List.of(message);
            } else if (message instanceof ServerMessage.State
                    || message instanceof ServerMessage.GameLogMessage
                    || message instanceof ServerMessage.GameOver) {
                out = feed.update();
            } else {
                return;
            }
            for (Spectator sp : spectators) {
                for (ServerMessage m : out) {
                    sp.connection.send(m);
                }
            }
        }
    }

    private void requireLobby() {
        if (phase != Phase.LOBBY) {
            throw new RoomException("not_in_lobby", "The game has already started.");
        }
    }

    private boolean anyHumanTaken() {
        for (Seat s : seats) {
            if (s.isHuman() && s.isTaken()) {
                return true;
            }
        }
        return false;
    }

    private String uniqueName(String requested) {
        String base = cleanName(requested);
        String name = base;
        int n = 2;
        while (nameTaken(name)) {
            name = base + " " + n++;
        }
        return name;
    }

    private boolean nameTaken(String name) {
        for (Seat s : seats) {
            if (name.equalsIgnoreCase(s.name)) {
                return true;
            }
        }
        for (Spectator sp : spectators) {
            if (name.equalsIgnoreCase(sp.name)) {
                return true;
            }
        }
        return false;
    }

    private void touch() {
        lastActivityMillis = System.currentTimeMillis();
    }

    static String cleanName(String name) {
        String n = name == null ? "" : name.strip();
        if (n.isEmpty()) {
            return "Player";
        }
        return n.length() > 30 ? n.substring(0, 30) : n;
    }
}
