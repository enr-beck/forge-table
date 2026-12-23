package forgetable.gateway.draft;

import forge.gamemodes.limited.CardRanker;
import forge.gamemodes.limited.LimitedPlayerAI;
import forge.item.PaperCard;
import java.util.ArrayList;
import java.util.List;

/**
 * Forge's pick tip for a human seat (phase 060): the cards Forge's draft AI would take from this pack in the
 * seat's place, best first. Everything is Forge's: its colours (DeckColors) and its ranking (CardRanker.
 * rankCardsInPack, which counts the earlier picks and the chosen colours). Nothing here rates a card.
 */
public final class DraftTips {

    /** How many of Forge's favourites the client marks (owner, 2026-12-21: ranks 1 to 3). */
    public static final int TOP = 3;

    private DraftTips() {}

    /**
     * Pack indices of Forge's favourites, best first (at most TOP). pool = the seat's picks in pick order.
     * cube = Forge's ranking for cubes instead of the sets' own. The colours are found the way LimitedPlayerAI.chooseCard finds its own: after each pick, while it may
     * still choose colours, Forge's DeckColors adds the colours of that card.
     */
    public static List<Integer> topPicks(List<PaperCard> pack, List<PaperCard> pool, boolean cube) {
        if (pack.isEmpty()) {
            return List.of();
        }
        List<PaperCard> ranked = PickRankings.with(cube, () -> new Tipper().rank(pack, pool));
        // Back to positions in the pack; two copies of a card are two positions.
        boolean[] used = new boolean[pack.size()];
        List<Integer> out = new ArrayList<>(TOP);
        for (PaperCard card : ranked) {
            if (out.size() == TOP) {
                break;
            }
            for (int i = 0; i < pack.size(); i++) {
                if (!used[i] && pack.get(i).equals(card)) {
                    used[i] = true;
                    out.add(i);
                    break;
                }
            }
        }
        return out;
    }

    /**
     * Forge's DeckColors can only be made inside Forge's package, but every LimitedPlayerAI has one (the protected
     * field deckCols, usable in a subclass). This throw-away AI player only lends it; it never drafts, so it needs
     * no BoosterDraft (null).
     */
    private static final class Tipper extends LimitedPlayerAI {

        Tipper() {
            super(0, null);
        }

        List<PaperCard> rank(List<PaperCard> pack, List<PaperCard> pool) {
            for (PaperCard pick : pool) {
                if (deckCols.canChoseMoreColors()) {
                    deckCols.addColorsOf(pick);
                }
            }
            return CardRanker.rankCardsInPack(
                    pack, List.copyOf(pool), deckCols.getChosenColors(), deckCols.canChoseMoreColors());
        }
    }
}
