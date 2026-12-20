package forgetable.gateway.sim;

import forge.ai.AiProfileUtil;
import forge.deck.Deck;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.ForgeBootstrap;
import java.io.BufferedWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;

/**
 * One of the processes of a tournament, started by {@link TournamentMain}: plays every jobs-th game of the
 * plan, one after the other, and appends each result to games-N.jsonl.
 *
 * Exit codes: 0 = all its games are played, 3 = start me again (after a timeout or crash Forge's game
 * thread may still be running and would disturb the next game, so the process ends).
 */
final class TournamentWorker {

    static final int START_AGAIN = 3;

    private TournamentWorker() {}

    public static void main(String[] args) throws Exception {
        Path decksDir = Path.of(args[0]);
        int gamesPerPair = Integer.parseInt(args[1]);
        long baseSeed = Long.parseLong(args[2]);
        int jobs = Integer.parseInt(args[3]);
        Path outDir = Path.of(args[4]);
        int number = Integer.parseInt(args[8]);

        // If the main program is killed, stop too instead of playing on in the background.
        ProcessHandle.current()
                .parent()
                .ifPresent(p -> p.onExit().thenRun(() -> Runtime.getRuntime().halt(1)));

        ForgeBootstrap.init(Config.forgeAssetsDir());
        Map<String, String> texts = Tournament.readDecks(decksDir);
        Map<String, Deck> decks = new HashMap<>();
        texts.forEach((name, text) -> decks.put(name, ForgeDecks.fromText(name, text)));

        List<Tournament.Planned> plan =
                Tournament.only(args[5], args[7], Tournament.plan(texts, gamesPerPair, baseSeed, args[6]));
        for (Tournament.Planned game : plan) {
            for (String ai : List.of(game.ai1(), game.ai2())) {
                if (!AiProfileUtil.getProfilesDisplayList().contains(ai)) {
                    throw new IllegalArgumentException("Forge has no AI profile \"" + ai + "\"");
                }
            }
        }
        Map<Tournament.Planned, Tournament.Played> done = Tournament.readPlayed(outDir);
        Path file = outDir.resolve("games-" + number + ".jsonl");
        try (BufferedWriter out = Files.newBufferedWriter(
                file, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND)) {
            out.newLine(); // ends a line cut off by a kill; blank lines are skipped when reading
            for (int i = number; i < plan.size(); i += jobs) {
                Tournament.Planned game = plan.get(i);
                if (done.containsKey(game)) {
                    continue;
                }
                Tournament.Played played = play(game, decks);
                out.write(Tournament.JSON.writeValueAsString(played));
                out.newLine();
                out.flush();
                if (played.end().equals("timeout") || played.end().equals("error")) {
                    Runtime.getRuntime().halt(START_AGAIN);
                }
            }
        }
        // Forge keeps some non-daemon threads alive; end the JVM explicitly.
        System.exit(0);
    }

    private static Tournament.Played play(Tournament.Planned game, Map<String, Deck> decks) throws Exception {
        // Copies: a game must not change the deck the next one uses.
        Deck deck1 = new Deck(decks.get(game.deck1()));
        Deck deck2 = new Deck(decks.get(game.deck2()));
        long start = System.currentTimeMillis();
        AiVsAiGame.Result r;
        try {
            r = AiVsAiGame.play(deck1, game.ai1(), deck2, game.ai2(), game.seed(), Config.simTimeoutSeconds());
        } catch (ExecutionException e) { // thrown inside the game
            System.out.printf("ERROR %s%n", game);
            e.printStackTrace(System.out);
            long millis = System.currentTimeMillis() - start;
            return new Tournament.Played(
                    game.deck1(), game.deck2(), game.seed(), null, null, "error", 0, millis, game.ai1(), game.ai2());
        }
        String winner = r.timedOut() ? null : deckOf(r.winnerSeat(), game);
        String end = r.timedOut() ? "timeout" : winner == null ? "draw" : "win";
        return new Tournament.Played(
                game.deck1(),
                game.deck2(),
                game.seed(),
                winner,
                deckOf(r.firstSeat(), game),
                end,
                r.turn(),
                r.millis(),
                game.ai1(),
                game.ai2());
    }

    private static String deckOf(int seat, Tournament.Planned game) {
        return switch (seat) {
            case 1 -> game.deck1();
            case 2 -> game.deck2();
            default -> null;
        };
    }
}
