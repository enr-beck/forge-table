package forgetable.gateway.sim;

import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameEndReason;
import forge.game.GameLogEntry;
import forge.game.GameOutcome;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.Match;
import forge.game.player.RegisteredPlayer;
import forge.player.GamePlayerUtil;
import forge.util.Localizer;
import forgetable.gateway.forge.GameSeed;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * One constructed game, AI vs AI, no GUI (phase 002; log since phase 030). Modelled on
 * forge.view.SimulateMatch (forge-gui-desktop). Used by {@link AiVsAiMain}, the tournament (phase 042) and tests.
 *
 * Forge must be initialised first (ForgeBootstrap.init). Forge has one random generator per JVM, so only
 * one game may run at a time.
 */
public final class AiVsAiGame {

    /** One line of Forge's game log, in the order Forge wrote them. {@code type} is e.g. "TURN" or "STACK_RESOLVE". */
    public record LogLine(String type, String message) {}

    /**
     * How the game ended.
     *
     * @param winner name of the winning AI, null for a draw
     * @param winnerSeat 1 or 2, 0 for a draw
     * @param firstSeat who had the first turn: 1 or 2, 0 if the game never started
     * @param turn last turn number (0 if the game never started)
     * @param winCondition Forge's reason, e.g. "Damage"; null for a draw
     * @param timedOut true if the game was stopped after the time limit
     * @param log Forge's whole game log, oldest entry first, without the match duration
     */
    public record Result(
            long seed,
            String winner,
            int winnerSeat,
            int firstSeat,
            int turn,
            String winCondition,
            boolean timedOut,
            long millis,
            List<LogLine> log) {}

    private AiVsAiGame() {}

    /** Forge's AI profile for the level "normal" (files in forge-gui/res/ai). */
    static final String DEFAULT_AI = "Default";

    /** Both sides with Forge's default AI. */
    public static Result play(Deck deck1, Deck deck2, long seed, int timeoutSeconds) throws Exception {
        return play(deck1, DEFAULT_AI, deck2, DEFAULT_AI, seed, timeoutSeconds);
    }

    /** Seeds Forge's random numbers, plays one game and returns once it is over or the time limit has passed. */
    public static Result play(Deck deck1, String ai1, Deck deck2, String ai2, long seed, int timeoutSeconds)
            throws Exception {
        GameSeed.apply(seed);

        GameRules rules = new GameRules(GameType.Constructed);
        rules.setAppliedVariants(EnumSet.of(GameType.Constructed));
        rules.setGamesPerMatch(1);

        List<RegisteredPlayer> players = new ArrayList<>();
        players.add(aiPlayer(deck1, "AI 1 (" + deck1.getName() + ")", 0, ai1));
        players.add(aiPlayer(deck2, "AI 2 (" + deck2.getName() + ")", 1, ai2));

        Match match = new Match(rules, players, "forge-table simulation");
        Game game = match.createGame();
        game.setNoGUIUser();

        ExecutorService executor = Executors.newSingleThreadExecutor();
        long start = System.currentTimeMillis();
        // startGame() blocks until the game is over when no human GUI is attached.
        Future<?> running = executor.submit(() -> match.startGame(game));
        boolean timedOut = false;
        try {
            running.get(timeoutSeconds, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            game.setGameOver(GameEndReason.Draw);
            timedOut = true;
        } finally {
            executor.shutdownNow();
        }
        long millis = System.currentTimeMillis() - start;

        // Forge logs how long the match took ("Match Duration 0m : 03s"). That is wall-clock time, not part
        // of the game, and would make two runs of the same seed differ, so it is left out.
        String duration = Localizer.getInstance().getMessage("lblMatchDuration");
        List<LogLine> log = new ArrayList<>();
        for (GameLogEntry entry : game.getGameLog().getAllEntries()) {
            if (entry.message() != null && entry.message().startsWith(duration)) {
                continue;
            }
            log.add(new LogLine(entry.type().name(), entry.message()));
        }

        GameOutcome outcome = game.getOutcome();
        if (outcome == null || outcome.isDraw()) {
            int turn = outcome == null ? 0 : outcome.getLastTurnNumber();
            return new Result(seed, null, 0, firstSeat(log), turn, null, timedOut, millis, log);
        }
        return new Result(
                seed,
                outcome.getWinningLobbyPlayer().getName(),
                players.indexOf(outcome.getWinningPlayer()) + 1,
                firstSeat(log),
                outcome.getLastTurnNumber(),
                String.valueOf(outcome.getWinCondition()),
                timedOut,
                millis,
                log);
    }

    /** Forge flips a coin for the first turn; its log names the player ("Turn 1 (AI 2 (green-stompy))"). */
    private static int firstSeat(List<LogLine> log) {
        for (LogLine line : log) {
            if (line.type().equals("TURN")) {
                return line.message().contains("(AI 1 (") ? 1 : 2;
            }
        }
        return 0;
    }

    private static RegisteredPlayer aiPlayer(Deck deck, String name, int avatar, String profile) {
        RegisteredPlayer rp = new RegisteredPlayer(deck);
        rp.setPlayer(GamePlayerUtil.createAiPlayer(name, avatar, profile));
        return rp;
    }
}
