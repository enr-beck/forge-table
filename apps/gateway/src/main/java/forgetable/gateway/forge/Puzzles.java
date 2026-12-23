package forgetable.gateway.forge;

import forge.gamemodes.puzzle.Puzzle;
import forge.localinstance.properties.ForgeConstants;
import forge.util.FileSection;
import forge.util.FileUtil;
import forgetable.gateway.protocol.PuzzleInfo;
import java.io.File;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Forge's puzzles (phase 053): the .pzl files in Forge's res/puzzle folder. A puzzle is a Forge game state (every
 * zone of both players, life, turn and phase) plus a goal that Forge enforces with a "Puzzle Goal" effect card.
 *
 * Only reading and listing happens here; the game itself is Forge's (Puzzle.applyToGame on the game thread).
 * Left out: puzzles in which the human also makes the opponent's decisions (HumanControl), because a seat only
 * answers for its own player; and the puzzles Forge cannot set up (BROKEN_IN_FORGE).
 */
public final class Puzzles {

    private static final String SUFFIX = ".pzl";

    /**
     * Puzzles whose board Forge 2.0.16 cannot set up: its game thread crashes in GameState.applyToGame, and the table
     * would stay empty for good. All 375 were tried on 2026-12-22. ForgeBugsTest.forgeStillCannotSetUpThisPuzzle fails
     * once a new Forge version can set one up.
     */
    private static final Set<String> BROKEN_IN_FORGE = Set.of("PS_ELD4", "PS_NEO4", "PS_ONE2", "PS_THB4");

    /**
     * Forge's practice game for beginners (phase 080): a file in the puzzle format in a folder of its own. It is not in
     * the list, but starts like a puzzle; the client explains it. TUTORIAL_ID in apps/web/src/tutorial/steps.ts.
     */
    public static final String TUTORIAL_ID = "HowToPlay";

    private Puzzles() {}

    private static List<PuzzleInfo> cached;

    /** All puzzles, sorted by name; read once per JVM (the files do not change while the gateway runs). */
    public static synchronized List<PuzzleInfo> list() {
        if (cached == null) {
            List<PuzzleInfo> list = new ArrayList<>();
            File[] files = new File(ForgeConstants.PUZZLE_DIR).listFiles((dir, name) -> name.endsWith(SUFFIX));
            for (File f : files == null ? new File[0] : files) {
                if (BROKEN_IN_FORGE.contains(id(f))) {
                    continue;
                }
                PuzzleInfo info = info(id(f), metadata(sections(f)));
                if (info != null) {
                    list.add(info);
                }
            }
            list.sort(Comparator.comparing(PuzzleInfo::name, String.CASE_INSENSITIVE_ORDER)
                    .thenComparing(PuzzleInfo::id));
            cached = List.copyOf(list);
        }
        return cached;
    }

    /** The listed puzzle with this id, or Forge's practice game, or null. */
    public static PuzzleInfo find(String id) {
        if (TUTORIAL_ID.equals(id)) {
            return info(id, metadata(sections(file(id))));
        }
        for (PuzzleInfo p : list()) {
            if (p.id().equals(id)) {
                return p;
            }
        }
        return null;
    }

    /** A new Forge Puzzle for one game (a game state is applied once, so every game gets its own). */
    public static Puzzle load(String id) {
        if (find(id) == null) {
            throw new IllegalArgumentException("Forge has no puzzle " + id);
        }
        return new Puzzle(sections(file(id)), id, false);
    }

    private static File file(String id) {
        return new File(TUTORIAL_ID.equals(id) ? ForgeConstants.TUTORIAL_DIR : ForgeConstants.PUZZLE_DIR, id + SUFFIX);
    }

    private static String id(File f) {
        return f.getName().substring(0, f.getName().length() - SUFFIX.length());
    }

    private static Map<String, List<String>> sections(File f) {
        return FileSection.parseSections(FileUtil.readFile(f));
    }

    /** "Key:value" lines of the [metadata] section, keys in lower case (Forge compares them ignoring case). */
    private static Map<String, String> metadata(Map<String, List<String>> sections) {
        Map<String, String> meta = new java.util.HashMap<>();
        for (String line : sections.getOrDefault("metadata", List.of())) {
            String[] split = line.split(":", 2);
            if (split.length == 2) {
                meta.put(split[0].strip().toLowerCase(java.util.Locale.ROOT), split[1].strip());
            }
        }
        return meta;
    }

    /** null = not offered (no name or goal, or HumanControl). */
    static PuzzleInfo info(String id, Map<String, String> meta) {
        String name = meta.get("name");
        String goal = meta.get("goal");
        if (name == null || goal == null || "true".equalsIgnoreCase(meta.get("humancontrol"))) {
            return null;
        }
        int turns;
        try {
            turns = Integer.parseInt(meta.getOrDefault("turns", "1").strip());
        } catch (NumberFormatException e) {
            turns = 1;
        }
        String description = meta.get("description");
        return new PuzzleInfo(
                id,
                name,
                meta.get("difficulty"),
                goal,
                turns,
                description == null ? null : description.replace("\\n", "\n"));
    }
}
