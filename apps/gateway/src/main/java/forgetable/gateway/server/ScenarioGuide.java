package forgetable.gateway.server;

import forgetable.gateway.protocol.ScenarioInfo;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads the guide of a test scenario (phase 059) from the comment lines at the top of its start-state file, so
 * the table can show what to try. Forge ignores these lines; only our own comments are read here, no game data.
 *
 * <pre>
 * # Goal: Trample damage with several blockers.
 * # Try: 1. Attack with Colossal Dreadmaw.
 * #      2. Split the damage among the blockers.
 * # Expect: The rest goes to the AI.
 * </pre>
 *
 * "Mode" (e.g. momirBasic, the protocol's name) is for the room, not for the player: see mode(Path).
 *
 * A line without a label continues the section above it; in "Try" a line starting with "2." (any number) starts the
 * next step. Older files without labels: the whole comment block is the goal.
 */
final class ScenarioGuide {
    private static final Pattern LABEL = Pattern.compile("(?i)^(goal|try|expect|mode):\\s*(.*)$");
    private static final Pattern STEP = Pattern.compile("^\\d+[.)]\\s*(.*)$");

    private ScenarioGuide() {}

    /** The guide of this file; null when it cannot be read (the game itself reports that). */
    static ScenarioInfo read(Path file) {
        try {
            String name = file.getFileName().toString().replaceFirst("\\.txt$", "");
            return parse(name, Files.readAllLines(file));
        } catch (IOException | UncheckedIOException e) {
            return null;
        }
    }

    /** The game mode named in the file's "Mode" line, null without one: Constructed. */
    static String mode(Path file) throws IOException {
        for (String raw : Files.readAllLines(file)) {
            String line = raw.strip();
            if (!line.isEmpty() && !line.startsWith("#")) {
                break;
            }
            Matcher label = LABEL.matcher(line.replaceFirst("^#\\s*", ""));
            if (label.matches() && label.group(1).equalsIgnoreCase("mode")) {
                return label.group(2).strip();
            }
        }
        return null;
    }

    static ScenarioInfo parse(String name, List<String> lines) {
        StringBuilder goal = new StringBuilder();
        StringBuilder expect = new StringBuilder();
        List<String> steps = new ArrayList<>();
        String section = "goal";
        for (String raw : lines) {
            String line = raw.strip();
            if (line.isEmpty()) {
                continue;
            }
            if (!line.startsWith("#")) {
                break; // the guide is only the comment block before the first game line
            }
            String text = line.substring(1).strip();
            if (text.isEmpty()) {
                continue;
            }
            Matcher label = LABEL.matcher(text);
            if (label.matches()) {
                section = label.group(1).toLowerCase();
                text = label.group(2).strip();
                if (text.isEmpty()) {
                    continue;
                }
                if (section.equals("try")) {
                    steps.add(stepText(text));
                    continue;
                }
            } else if (section.equals("try")) {
                Matcher step = STEP.matcher(text);
                if (step.matches() || steps.isEmpty()) {
                    steps.add(stepText(text));
                } else {
                    steps.set(steps.size() - 1, steps.get(steps.size() - 1) + " " + text);
                }
                continue;
            }
            if (section.equals("mode")) {
                continue;
            }
            StringBuilder target = section.equals("expect") ? expect : goal;
            if (!target.isEmpty()) {
                target.append(' ');
            }
            target.append(text);
        }
        return new ScenarioInfo(name, goal.toString(), List.copyOf(steps), expect.isEmpty() ? null : expect.toString());
    }

    private static String stepText(String text) {
        Matcher step = STEP.matcher(text);
        return step.matches() ? step.group(1).strip() : text;
    }
}
