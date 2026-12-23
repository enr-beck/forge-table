package forgetable.gateway.draft;

import forge.card.CardEdition;
import forge.gamemodes.limited.ThemedChaosDraft;
import forge.model.FModel;
import forgetable.gateway.protocol.DraftSet;
import forgetable.gateway.protocol.DraftTheme;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Predicate;

/**
 * Forge's themes for drafts with random sets ("themed chaos draft"): core sets, one plane, sets legal in a format, …
 * Forge says which sets belong to a theme; only sets of {@link DraftSets} are drawn.
 */
public final class DraftThemes {

    /** Forge's theme without a restriction; the same as choosing no theme, so it is not offered. */
    static final String ALL_SETS = "DEFAULT";

    private DraftThemes() {}

    private static List<DraftTheme> cached;

    /** In Forge's order; only themes with a different set for every pack round. Computed once per JVM. */
    public static synchronized List<DraftTheme> list() {
        if (cached == null) {
            List<ThemedChaosDraft> themes = new ArrayList<>();
            FModel.getThemedChaosDrafts().forEach(themes::add);
            themes.sort(null); // null = the order the class defines itself (compareTo)
            List<DraftTheme> offered = new ArrayList<>();
            for (ThemedChaosDraft theme : themes) {
                int count = sets(theme.getTag()).size();
                if (!ALL_SETS.equals(theme.getTag()) && count >= DraftSetList.ROUNDS) {
                    offered.add(new DraftTheme(theme.getTag(), theme.getLabel(), count));
                }
            }
            cached = List.copyOf(offered);
        }
        return cached;
    }

    /** True for an id from {@link #list()}. */
    public static boolean exists(String id) {
        return list().stream().anyMatch(t -> t.id().equals(id));
    }

    /** The sets of a theme of Forge's, newest first; null = every set. */
    static List<DraftSet> sets(String id) {
        if (id == null) {
            return DraftSets.cached();
        }
        Predicate<CardEdition> inTheme = FModel.getThemedChaosDrafts().get(id).getEditionFilter();
        return DraftSets.cached().stream()
                .filter(s -> inTheme.test(DraftSets.find(s.code())))
                .toList();
    }
}
