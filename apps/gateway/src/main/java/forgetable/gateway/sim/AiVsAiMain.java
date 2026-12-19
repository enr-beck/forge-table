package forgetable.gateway.sim;

import com.fasterxml.jackson.databind.ObjectMapper;
import forge.deck.Deck;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.forge.GameSeed;
import java.io.BufferedWriter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Phase 002 feasibility check: one constructed game, AI vs AI, no GUI (the game itself: {@link AiVsAiGame}).
 *
 * Usage: AiVsAiMain <deck1.txt> <deck2.txt>, optionally with -Dsim.seed=<number> and -Dsim.log=<file.jsonl>
 * (phase 030: writes Forge's whole game log, one JSON object per line).
 * Exit codes: 0 = game finished, 2 = timeout (draw), 64 = bad arguments, 1 = error.
 */
public final class AiVsAiMain {

    private static final ObjectMapper JSON = new ObjectMapper();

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
        System.out.printf("SEED %d (same seed again: -Dsim.seed=%d)%n", seed, seed);

        Deck deck1 = ForgeDecks.fromFile(Path.of(args[0]));
        Deck deck2 = ForgeDecks.fromFile(Path.of(args[1]));

        int timeout = Config.simTimeoutSeconds();
        AiVsAiGame.Result result = AiVsAiGame.play(deck1, deck2, seed, timeout);
        if (result.timedOut()) {
            System.out.printf("Timeout after %d s – stopped the game as a draw.%n", timeout);
        }
        // Forge's own summary lines ("... has won because ...").
        result.log().stream()
                .filter(line -> line.type().equals("MATCH_RESULTS"))
                .forEach(line -> System.out.println(line.message()));

        if (result.winner() == null) {
            System.out.printf("RESULT: draw after %d ms%n", result.millis());
        } else {
            System.out.printf(
                    "RESULT: %s won on turn %d (%s) after %d ms%n",
                    result.winner(), result.turn(), result.winCondition(), result.millis());
        }

        String logFile = System.getProperty("sim.log", "").trim();
        if (!logFile.isEmpty()) {
            Path path = Path.of(logFile);
            writeLog(path, result, deck1, deck2);
            System.out.printf(
                    "LOG %s (%d entries)%n", path.toAbsolutePath(), result.log().size());
        }
        // Forge keeps some non-daemon threads alive; end the JVM explicitly.
        System.exit(result.timedOut() ? 2 : 0);
    }

    /**
     * JSON Lines: one JSON object per line, so the file can be read line by line (e.g. with node).
     * First line kind "game" (seed, decks), then one line kind "log" per entry of Forge's game log, oldest
     * first, last line kind "result". No time stamps or durations, so two runs with the same seed give the
     * same file. A LinkedHashMap keeps the keys in the order they were put in.
     */
    static void writeLog(Path path, AiVsAiGame.Result result, Deck deck1, Deck deck2) throws IOException {
        if (path.getParent() != null) {
            Files.createDirectories(path.getParent());
        }
        try (BufferedWriter out = Files.newBufferedWriter(path, StandardCharsets.UTF_8)) {
            Map<String, Object> game = new LinkedHashMap<>();
            game.put("kind", "game");
            game.put("seed", result.seed());
            game.put("deck1", deck1.getName());
            game.put("deck2", deck2.getName());
            writeLine(out, game);
            for (AiVsAiGame.LogLine line : result.log()) {
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("kind", "log");
                entry.put("type", line.type());
                entry.put("message", line.message());
                writeLine(out, entry);
            }
            Map<String, Object> end = new LinkedHashMap<>();
            end.put("kind", "result");
            end.put("winner", result.winner());
            end.put("turn", result.turn());
            end.put("winCondition", result.winCondition());
            end.put("timedOut", result.timedOut());
            writeLine(out, end);
        }
    }

    private static void writeLine(BufferedWriter out, Map<String, Object> value) throws IOException {
        out.write(JSON.writeValueAsString(value));
        out.newLine();
    }
}
