package forgetable.gateway.server;

import forge.game.Game;
import forge.game.GameRules;
import forge.game.GameState;
import forge.game.GameType;
import forge.game.player.Player;
import forge.game.player.RegisteredPlayer;
import forge.gamemodes.match.HostedMatch;
import forge.gui.interfaces.IGuiGame;
import forge.player.GamePlayerUtil;
import forgetable.gateway.deck.GameModes;
import forgetable.gateway.forge.BoardGuard;
import forgetable.gateway.forge.GuardedAi;
import forgetable.gateway.forge.Puzzles;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.PuzzleInfo;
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

/**
 * Builds and starts Forge's match for one room: one ProtocolGuiGame per human, the AI as Forge AI player. Used once:
 * prepare under the room's lock, because it reads the seats, then start without it, because Forge may take long and
 * calls back into the room.
 */
final class MatchStarter {

    /**
     * What is played.
     *
     * mode: the room's mode as Forge's game type; gameType: the same, or Forge's limited type for the matches of a pod.
     * puzzle: the Forge puzzle of this room (phase 053), else null.
     * startState: the file every game begins with instead of shuffled decks (FT_START_STATE or a scenario), else null.
     * aiProfile: how Forge's AI plays (AiLevels).
     */
    record Plan(GameType mode, GameType gameType, int bestOf, PuzzleInfo puzzle, Path startState, String aiProfile) {}

    /** What the room learns about its match. All but matchOver come on Forge's game thread. */
    interface Listener {
        /** The match has ended without another game over: a player quit (Forge's NextGameDecision.QUIT). */
        void matchOver();

        /** A game has ended, after its outcome and last events. */
        void gameEnded(HostedMatch match);

        /** A game of the match is set up and about to begin. */
        void gameStarts();

        /** Forge could not put the start state on the table; the game does not take place. */
        void setupFailed(Throwable cause);

        /** The board is getting, or has got, too large (BoardGuard). */
        void boardLimit(ServerMessage.BoardLimit message);
    }

    /**
     * Forge's puzzle goal goes to the player whose lobby player is Forge's single "GUI player" (Puzzle.addGoalEnforcement
     * looks for it), so a puzzle room seats its human as that player. The lobby player's name is global; this lock
     * keeps two puzzle rooms from naming it at the same time while Forge creates the players.
     */
    private static final Object GUI_PLAYER_LOCK = new Object();

    private final GatewaySettings settings;
    private final ImageRegistry images;
    private final Listener listener;

    private final HostedMatch match = new HostedMatch();
    private final List<RegisteredPlayer> players = new ArrayList<>();
    private final Map<RegisteredPlayer, IGuiGame> guis = new HashMap<>();
    private Plan plan;
    /** The board the games begin with; null = shuffled decks. */
    private GameState start;

    private GameType type;
    private String guiPlayerName;
    /** Forge's usual starting hand, noted for a start state. */
    private int handSize;

    MatchStarter(GatewaySettings settings, ImageRegistry images, Listener listener) {
        this.settings = settings;
        this.images = images;
        this.listener = listener;
    }

    /** Creates the players and the humans' GUIs. */
    HostedMatch prepare(Plan plan, Seat[] seats) {
        this.plan = plan;
        if (plan.puzzle() != null) {
            // A Forge Puzzle is a game state that also adds Forge's goal card and turn limit when applied.
            start = Puzzles.load(plan.puzzle().id());
        } else {
            start = plan.startState() == null ? null : loadStartState(plan.startState());
        }
        // Forge's game type Puzzle skips the mulligan and lets seat 0 begin, like Forge's own puzzle mode.
        type = start == null ? plan.gameType() : GameType.Puzzle;
        guiPlayerName = seats[0].name;
        for (Seat s : seats) {
            RegisteredPlayer rp = registeredPlayer(s, seats.length);
            if (s.isHuman()) {
                rp.setPlayer(
                        plan.puzzle() != null
                                ? GamePlayerUtil.getGuiPlayer() // named in start, see GUI_PLAYER_LOCK
                                : GamePlayerUtil.getGuiPlayer(s.name, 0, 0, false));
                guis.put(
                        rp,
                        s.createGui(
                                Duration.ofSeconds(settings.replyTimeoutSeconds()),
                                Duration.ofMillis(settings.tipTimeoutMs()),
                                images));
            } else {
                rp.setPlayer(GuardedAi.create(
                        s.name, 1, plan.aiProfile(), settings.maxPermanents(), settings.maxCounters()));
            }
            players.add(rp);
        }
        return match;
    }

    private RegisteredPlayer registeredPlayer(Seat s, int seatCount) {
        // forVariants puts the deck's commanders (and an Oathbreaker deck's signature spell) into the command
        // zone and sets Forge's starting life: Commander 40, Brawl 25 with two players, Tiny Leaders 25,
        // Oathbreaker 20; as Forge's own lobby does. In Momir Basic and MoJhoSto it does the same for the deck's
        // avatars, whose printed numbers change life and hand size (24 and 7, 19 and 9).
        RegisteredPlayer rp = GameModes.isCommanderType(type) || GameModes.hasFixedDeck(type)
                ? RegisteredPlayer.forVariants(seatCount, EnumSet.of(type), s.deck, null, false, null, null)
                : new RegisteredPlayer(s.deck);
        if (start != null) {
            if (GameModes.hasFixedDeck(plan.mode())) {
                rp.assignVanguardAvatar(); // the type here is Puzzle, so forVariants was not used
            }
            handSize = rp.getStartingHand();
            rp.setStartingHand(0); // the state file decides every zone
        }
        return rp;
    }

    /** Starts the match; Forge runs the game on a thread of its own. */
    void start() {
        match.setOnMatchOver(listener::matchOver);
        match.setEndGameHook(() -> listener.gameEnded(match));
        match.setStartGameHook(this::playGame);
        GameRules rules = new GameRules(type);
        rules.setAppliedVariants(EnumSet.of(type));
        rules.setGamesPerMatch(plan.bestOf());
        // Between the games of a match Forge's AI swaps cards against the deck its opponent played, as in Forge's
        // own matches (HostedMatch.getDefaultRules). It names the swaps in the game log.
        rules.setAISideboardingEnabled(true);
        // HostedMatch wires each GUI to its human's PlayerControllerHuman and runs the game on its own thread.
        // With several games per match it waits between games for every human's "next game" (Seat.nextGame).
        if (plan.puzzle() == null) {
            match.startMatch(rules, EnumSet.of(type), players, guis, null);
            return;
        }
        synchronized (GUI_PLAYER_LOCK) {
            // startMatch creates the players (and copies this name) before it hands the game to its own thread.
            GamePlayerUtil.getGuiPlayer().setName(guiPlayerName);
            match.startMatch(rules, EnumSet.of(type), players, guis, null);
        }
    }

    /**
     * Runs on Forge's game thread when the first turn is set up, before anyone has priority, and plays the game itself
     * at its end, so that BoardGuard can end one with an endless board. For a start state this is also the moment to
     * apply it (as in Forge's puzzle mode): called from any other thread, applyToGame would only queue the change on
     * that thread.
     */
    private void playGame() {
        Game game = match.getGame();
        listener.gameStarts();
        if (start != null) {
            try {
                applyStartState(game);
            } catch (RuntimeException | Error e) {
                listener.setupFailed(e);
                throw e;
            }
        }
        BoardGuard.play(game, settings.maxPermanents(), settings.maxCounters(), listener::boardLimit);
    }

    /** Puts the board of a start-state file or puzzle on the table. */
    private void applyStartState(Game game) {
        start.applyToGame(game);
        for (Player p : game.getPlayers()) {
            if (GameModes.hasFixedDeck(plan.mode())) {
                // applyToGame empties the command zone, and a state file cannot name avatars: Forge looks its
                // cards up without the Vanguard ones. So Forge puts them there again.
                p.initVariantsZones(p.getRegisteredPlayer());
            }
            // Forge takes the starting hand of 0 as maximum hand size too; like Forge's puzzle mode
            // (Puzzle.setupMaxPlayerHandSize) the hand size goes back to its usual value.
            p.setStartingHandSize(handSize);
            p.setMaxHandSize(handSize);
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
}
