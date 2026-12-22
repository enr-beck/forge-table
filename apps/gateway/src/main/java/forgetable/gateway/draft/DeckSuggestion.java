package forgetable.gateway.draft;

import forge.deck.Deck;
import forge.gamemodes.limited.SealedDeckBuilder;
import forge.item.PaperCard;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * A complete 40-card deck Forge's AI would build from a player's pool (phase 061): pool cards (as indices)
 * plus basic lands. Every choice is Forge's; this class only translates its deck into pool indices.
 *
 * Drafts use Forge's sealed builder too: it chooses the two colours from the finished pool. Forge's booster
 * draft builder needs the colours its AI settled on while picking, and a person has not told Forge any.
 *
 * lands = number of each basic land, in the order of the basicLands given to {@link #of}.
 */
public record DeckSuggestion(List<Integer> main, List<Integer> lands) {

    /**
     * Forge's deck for this pool; the same seed gives the same deck. cube = a pool from a cube.
     *
     * @throws RuntimeException from Forge if it cannot build a deck (e.g. a pool without coloured cards)
     */
    public static DeckSuggestion of(
            List<PaperCard> pool, String landSetCode, long seed, List<String> basicLands, boolean cube) {
        // Forge removes cards from the list it gets, so it works on a copy.
        Deck deck = PickRankings.with(
                cube,
                () -> SeededRandom.with(
                        seed, () -> new SealedDeckBuilder(new ArrayList<>(pool)).buildDeck(landSetCode)));
        boolean[] used = new boolean[pool.size()];
        List<Integer> main = new ArrayList<>();
        int[] lands = new int[basicLands.size()];
        for (Map.Entry<PaperCard, Integer> entry : deck.getMain()) {
            PaperCard card = entry.getKey();
            int count = entry.getValue();
            int basic = basicLands.indexOf(card.getName());
            if (basic >= 0) {
                lands[basic] += count;
                continue;
            }
            for (int i = 0; i < pool.size() && count > 0; i++) {
                if (!used[i] && pool.get(i).equals(card)) {
                    used[i] = true;
                    main.add(i);
                    count--;
                }
            }
            if (count > 0) {
                throw new IllegalStateException("Forge's deck has a card that is not in the pool: " + card);
            }
        }
        List<Integer> landList = new ArrayList<>();
        for (int n : lands) {
            landList.add(n);
        }
        return new DeckSuggestion(main, landList);
    }
}
