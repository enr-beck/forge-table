package forgetable.gateway.sim;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * AI tournament (phase 042): every deck of a folder against every other one, Forge's AI on both sides.
 * Forge has one random generator per JVM, so games run side by side only in separate processes
 * ({@link TournamentWorker}); this program starts them, shows the progress and writes the report.
 *
 * Usage: TournamentMain <decks folder> <games per pairing> <seed> <jobs> <output folder> <heap per job, e.g. 1g>
 * <deck name: only its games, or "all"> <AI profile> <AI profile of that deck, or "same">
 * Started again with the same output folder it plays only the games still missing.
 */
public final class TournamentMain {

    private static final int PROGRESS_SECONDS = 30;

    private TournamentMain() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 9) {
            System.err.println(
                    "Usage: TournamentMain <decks> <games per pairing> <seed> <jobs> <output> <heap> <deck or all> <AI> <AI of deck or same>");
            System.exit(64);
        }
        Map<String, String> decks = Tournament.readDecks(Path.of(args[0]));
        List<Tournament.Planned> plan = Tournament.only(
                args[6], args[8], Tournament.plan(decks, Integer.parseInt(args[1]), Long.parseLong(args[2]), args[7]));
        int jobs = Integer.parseInt(args[3]);
        Path outDir = Path.of(args[4]);
        Files.createDirectories(outDir);
        int before = playedOf(plan, outDir).size();
        System.out.printf(
                "TOURNAMENT %d decks, %d games (%d already played), %d jobs%n",
                decks.size(), plan.size(), before, jobs);

        long start = System.currentTimeMillis();
        Process[] workers = new Process[jobs];
        for (int n = 0; n < jobs; n++) {
            workers[n] = startWorker(args, n);
        }
        boolean failed = false;
        int running = jobs;
        long nextProgress = start + PROGRESS_SECONDS * 1000L;
        while (running > 0) {
            for (int n = 0; n < jobs; n++) {
                if (workers[n] == null || !workers[n].waitFor(200, TimeUnit.MILLISECONDS)) {
                    continue;
                }
                int code = workers[n].exitValue();
                if (code == TournamentWorker.START_AGAIN) {
                    workers[n] = startWorker(args, n);
                    continue;
                }
                if (code != 0) {
                    failed = true;
                    System.out.printf("JOB %d stopped with exit code %d, see worker-%d.log%n", n, code, n);
                }
                workers[n] = null;
                running--;
            }
            if (System.currentTimeMillis() >= nextProgress) {
                nextProgress += PROGRESS_SECONDS * 1000L;
                progress(playedOf(plan, outDir).size(), before, plan.size(), start);
            }
        }

        Collection<Tournament.Played> played = playedOf(plan, outDir);
        TournamentReport report = new TournamentReport(decks.keySet(), played);
        Files.writeString(outDir.resolve("report.md"), report.markdown(), StandardCharsets.UTF_8);
        Files.writeString(outDir.resolve("matrix.csv"), report.matrixCsv(), StandardCharsets.UTF_8);
        System.out.print(report.markdown());
        System.out.printf(
                "DONE %d of %d games in %d s, %s%n",
                played.size(),
                plan.size(),
                (System.currentTimeMillis() - start) / 1000,
                outDir.toAbsolutePath().normalize().resolve("report.md"));
        System.exit(failed ? 1 : 0);
    }

    /** The games of this plan that have a result; other games in the folder (older decks) do not count. */
    private static List<Tournament.Played> playedOf(List<Tournament.Planned> plan, Path outDir) throws IOException {
        Map<Tournament.Planned, Tournament.Played> all = Tournament.readPlayed(outDir);
        List<Tournament.Played> played = new ArrayList<>();
        for (Tournament.Planned game : plan) {
            if (all.containsKey(game)) {
                played.add(all.get(game));
            }
        }
        return played;
    }

    private static void progress(int done, int before, int total, long start) {
        long seconds = (System.currentTimeMillis() - start) / 1000;
        int now = done - before;
        String left = now == 0 ? "?" : String.valueOf(seconds * (total - done) / now / 60);
        System.out.printf("PROGRESS %d of %d games after %d s, about %s min left%n", done, total, seconds, left);
    }

    /** Starts this Java again with the same classpath and the worker as main class. */
    private static Process startWorker(String[] args, int number) throws IOException {
        List<String> command = new ArrayList<>(List.of(
                Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-Xmx" + args[5],
                // Forge prints every StackOverflowError of its AI (caught, harmless) with 1000 lines: keep 20.
                "-XX:MaxJavaStackTraceDepth=20",
                "-cp",
                System.getProperty("java.class.path"),
                TournamentWorker.class.getName()));
        command.addAll(List.of(args).subList(0, 5));
        command.addAll(List.of(args).subList(6, 9));
        command.add(String.valueOf(number));
        File log = Path.of(args[4], "worker-" + number + ".log").toFile();
        return new ProcessBuilder(command)
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.appendTo(log))
                .start();
    }
}
