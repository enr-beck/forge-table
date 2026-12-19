package forgetable.gateway;

import forge.ai.AiProfileUtil;
import forge.localinstance.properties.ForgeConstants;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

/**
 * Forge's AI profiles for fuzz games (phase 037): the same profiles, with Flat Monte Carlo switched off.
 *
 * <p>Why: Forge's AI refines many decisions with Monte Carlo rollouts limited by time (FLAT_MC_DECISION_BUDGET_MS,
 * 450 ms in the default profile). Under CPU load it manages fewer rollouts, draws fewer random numbers and may decide
 * otherwise, so the same seeds gave another game (FuzzRepeatTest: same state, 163 instead of 225 draws before the
 * same decision on 2 CPUs). Without the rollouts the AI decides from its rules alone and repeats; it plays weaker,
 * which matters little for finding gateway errors.
 *
 * <p>The profiles are global in Forge, so they are swapped only while a fuzz game runs and restored afterwards.
 */
final class FuzzAiProfiles {

    private static final Path DIR = Path.of("target", "fuzz-ai-profiles");

    private FuzzAiProfiles() {}

    /** Loads the copies without Monte Carlo; {@link #restore} loads Forge's own again. */
    static synchronized void useWithoutMonteCarlo() {
        try {
            Files.createDirectories(DIR);
            try (Stream<Path> files = Files.list(Path.of(ForgeConstants.AI_PROFILE_DIR))) {
                for (Path p : files.filter(f -> f.toString().endsWith(".ai")).toList()) {
                    List<String> lines = Files.readAllLines(p).stream()
                            .filter(l -> !l.startsWith("FLAT_MC_ENABLED="))
                            .collect(java.util.stream.Collectors.toList());
                    lines.add("FLAT_MC_ENABLED=false");
                    Files.write(DIR.resolve(p.getFileName()), lines);
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        AiProfileUtil.loadAllProfiles(DIR.toAbsolutePath().toString());
    }

    static synchronized void restore() {
        AiProfileUtil.loadAllProfiles(ForgeConstants.AI_PROFILE_DIR);
    }
}
