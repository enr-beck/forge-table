package forgetable.gateway.draft;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import forge.card.CardEdition;
import forge.model.FModel;
import forgetable.gateway.protocol.DraftSet;

/**
 * The sets offered for a draft, straight from Forge's edition data: core sets and expansions for
 * which Forge has a booster definition and a normal draft. Left out: Commander drafts and the
 * "draft matters" sets (Conspiracy, type DRAFT in Forge), whose cards ask questions during the
 * draft that forge-table does not show yet. Sets released after today are left out too.
 */
public final class DraftSets {

    private DraftSets() {
    }

    private static List<DraftSet> cached;

    /** {@link #list()}, computed once per JVM (Forge's editions do not change while it runs). */
    public static synchronized List<DraftSet> cached() {
        if (cached == null) {
            cached = List.copyOf(list());
        }
        return cached;
    }

    /** Newest first. */
    public static List<DraftSet> list() {
        List<CardEdition> editions = new ArrayList<>();
        for (CardEdition e : FModel.getMagicDb().getEditions()) {
            if (isDraftable(e)) {
                editions.add(e);
            }
        }
        editions.sort(Comparator.comparing(CardEdition::getDate).reversed().thenComparing(CardEdition::getCode));
        List<DraftSet> sets = new ArrayList<>();
        for (CardEdition e : editions) {
            sets.add(new DraftSet(e.getCode(), e.getName()));
        }
        return sets;
    }

    /** The edition for a code from {@link #list()}, or null. Codes are compared ignoring case. */
    public static CardEdition find(String code) {
        if (code == null) {
            return null;
        }
        CardEdition e = FModel.getMagicDb().getEditions().get(code.strip().toUpperCase(java.util.Locale.ROOT));
        return e != null && isDraftable(e) ? e : null;
    }

    static boolean isDraftable(CardEdition e) {
        CardEdition.Type type = e.getType();
        return (type == CardEdition.Type.CORE || type == CardEdition.Type.EXPANSION)
                && e.getDraftType() == CardEdition.DraftType.Normal
                && FModel.getMagicDb().getBoosters().contains(e.getCode())
                && !e.getDate().after(new java.util.Date()); // not yet released: Forge's card data may be incomplete
    }
}
