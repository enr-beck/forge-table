package forgetable.gateway.draft;

import forge.gamemodes.limited.IBoosterDraft;
import java.util.function.Supplier;

/**
 * Which pick rankings Forge's draft AI uses: those of the card's own set, or for cubes Forge's ranking from Cube
 * Cobra (a common in one set may be a first pick in another, so set rankings say little in a cube).
 *
 * Forge keeps the choice in one static field for the whole JVM. Several drafts may run at once, so everything that
 * rates cards runs through {@link #with}: it sets the field and lets only one thread in at a time.
 */
final class PickRankings {

    /** The file Forge names for its own cubes (CustomLimited, CubeImporter). */
    private static final String CUBE_FILE = "rankings_cubecobra.txt";

    private PickRankings() {}

    static synchronized <T> T with(boolean cube, Supplier<T> work) {
        String before = IBoosterDraft.CUSTOM_RANKINGS_FILE[0];
        IBoosterDraft.CUSTOM_RANKINGS_FILE[0] = cube ? CUBE_FILE : null;
        try {
            return work.get();
        } finally {
            IBoosterDraft.CUSTOM_RANKINGS_FILE[0] = before;
        }
    }
}
