package forgetable.gateway.sim;

import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameEndReason;
import forge.game.GameLogEntry;
import forge.game.GameLogEntryType;
import forge.game.GameOutcome;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.Match;
import forge.game.player.RegisteredPlayer;
import forge.player.GamePlayerUtil;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.forge.GameSeed;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Phase 002 feasibility check: one constructed game, AI vs AI, no GUI.
 * Modelled on forge.view.SimulateMatch (forge-gui-desktop).
 *
 * Usage: AiVsAiMain <deck1.txt> <deck2.txt>, optionally with -Dsim.seed=<number>
 * Exit codes: 0 = game finished, 2 = timeout (draw), 64 = bad arguments, 1 = error.
 */
public final class AiVsAiMain {

    private AiVsAiMain() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 2) {
            System.err.println("Usage: AiVsAiMain <deck1.txt> <deck2.txt>");
            System.exit(64);
        }
        long t0 = System.currentTimeMillis();
        ForgeBootstrap.init(Config.forgeAssetsDir());
        System.out.printf("Forge initialised in %d ms%n", System.currentTimeMillis() - t0);

        long seed = GameSeed.fromProperty("sim.seed");
        GameSeed.apply(seed);
        System.out.printf("SEED %d (same seed again: -Dsim.seed=%d)%n", seed, seed);

        Deck deck1 = ForgeDecks.fromFile(Path.of(args[0]));
        Deck deck2 = ForgeDecks.fromFile(Path.of(args[1]));

        GameRules rules = new GameRules(GameType.Constructed);
        rules.setAppliedVariants(EnumSet.of(GameType.Constructed));
        rules.setGamesPerMatch(1);

        List<RegisteredPlayer> players = new ArrayList<>();
        players.add(aiPlayer(deck1, "AI 1 (" + deck1.getName() + ")", 0));
        players.add(aiPlayer(deck2, "AI 2 (" + deck2.getName() + ")", 1));

        Match match = new Match(rules, players, "forge-table simulation");
        Game game = match.createGame();
        game.setNoGUIUser();

        int timeout = Config.simTimeoutSeconds();
        ExecutorService executor = Executors.newSingleThreadExecutor();
        long start = System.currentTimeMillis();
        // startGame() blocks until the game is over when no human GUI is attached.
        Future<?> running = executor.submit(() -> match.startGame(game));
        int exitCode = 0;
        try {
            running.get(timeout, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            System.out.printf("Timeout after %d s – stopping game as a draw.%n", timeout);
            game.setGameOver(GameEndReason.Draw);
            exitCode = 2;
        } finally {
            executor.shutdownNow();
        }
        long ms = System.currentTimeMillis() - start;

        List<GameLogEntry> results = new ArrayList<>(game.getGameLog().getLogEntries(GameLogEntryType.MATCH_RESULTS));
        Collections.reverse(results);
        results.forEach(System.out::println);

        GameOutcome outcome = game.getOutcome();
        if (outcome == null || outcome.isDraw()) {
            System.out.printf("RESULT: draw after %d ms%n", ms);
        } else {
            System.out.printf(
                    "RESULT: %s won on turn %d (%s) after %d ms%n",
                    outcome.getWinningLobbyPlayer().getName(),
                    outcome.getLastTurnNumber(),
                    outcome.getWinCondition(),
                    ms);
        }
        // Forge keeps some non-daemon threads alive; end the JVM explicitly.
        System.exit(exitCode);
    }

    private static RegisteredPlayer aiPlayer(Deck deck, String name, int avatar) {
        RegisteredPlayer rp = new RegisteredPlayer(deck);
        rp.setPlayer(GamePlayerUtil.createAiPlayer(name, avatar));
        return rp;
    }
}
