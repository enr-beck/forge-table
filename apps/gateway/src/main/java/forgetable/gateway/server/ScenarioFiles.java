package forgetable.gateway.server;

import forgetable.gateway.protocol.ScenarioInfo;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The test scenarios to choose from in the browser (phase 066): the start-state files (*.txt) of one folder. Read on
 * each call, so a new or edited file shows without a restart. Scenario rooms have two seats, so files with a third
 * player are left out.
 */
final class ScenarioFiles {
    /** A game line of the third or fourth player ("p2life=20"); Forge counts the players from p0. */
    private static final Pattern MORE_THAN_TWO_PLAYERS = Pattern.compile("(?i)^p[2-9].*");

    private ScenarioFiles() {}

    /** The guides of all files in the folder: those made for playing by hand (try-...) first, then by name. */
    static List<ScenarioInfo> list(Path dir) {
        return files(dir).stream()
                .map(ScenarioGuide::read)
                .filter(Objects::nonNull)
                .toList();
    }

    /**
     * The file of the scenario with this name, null if the folder has none. The name comes from the client: it is only
     * compared with the files found, never made into a path, so it cannot reach a file outside the folder.
     */
    static Path find(Path dir, String name) {
        for (Path file : files(dir)) {
            if (file.getFileName().toString().equals(name + ".txt")) {
                return file;
            }
        }
        return null;
    }

    private static List<Path> files(Path dir) {
        List<Path> found = new ArrayList<>();
        // "try (...)" closes the folder listing at the end of the block, also after an error.
        try (Stream<Path> all = Files.list(dir)) {
            for (Path file : all.toList()) {
                if (file.getFileName().toString().endsWith(".txt") && isForTwo(file)) {
                    found.add(file);
                }
            }
        } catch (IOException e) {
            System.err.println("cannot read the scenarios in " + dir + ": " + e);
            return List.of();
        }
        found.sort(Comparator.comparing(
                        (Path file) -> !file.getFileName().toString().startsWith("try-"))
                .thenComparing(file -> file.getFileName().toString()));
        return found;
    }

    private static boolean isForTwo(Path file) throws IOException {
        for (String line : Files.readAllLines(file)) {
            if (MORE_THAN_TWO_PLAYERS.matcher(line.strip()).matches()) {
                return false;
            }
        }
        return true;
    }
}
