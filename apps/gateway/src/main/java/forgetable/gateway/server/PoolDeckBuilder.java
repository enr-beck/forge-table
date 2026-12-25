package forgetable.gateway.server;

import forge.card.mana.ManaCostShard;
import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.deck.DeckgenUtil;
import forge.item.PaperCard;
import forge.model.FModel;
import forgetable.gateway.draft.DeckSuggestion;
import forgetable.gateway.protocol.ServerMessage;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Decks from one seat's pool of a draft or sealed event: cards are named by their index in the pool, basic lands come
 * on top. Whether a deck is legal is not decided here.
 *
 * landSetCode: the set the basic lands are taken from, null = any. cube: the pool comes from a cube.
 */
record PoolDeckBuilder(List<PaperCard> pool, String landSetCode, boolean cube) {

    /** Basic lands in the order of SubmitDraftDeck.lands (WUBRG). */
    static final List<String> BASIC_LANDS = List.of("Plains", "Island", "Swamp", "Mountain", "Forest");
    /** Most copies of one basic land in a submitted deck; plenty for any limited deck. */
    private static final int MAX_BASIC_LANDS = 40;
    /**
     * Copies of each basic land put into the sideboard of a submitted deck (phase 012), so the lands can
     * change with the cards between the games of a match – as Forge's own sealed mode adds basic lands
     * to the pool.
     */
    private static final int SIDEBOARD_BASIC_LANDS = 10;

    /** main = pool indices, lands = number of each basic land; the rest of the pool is the sideboard. */
    Deck build(String name, List<Integer> main, List<Integer> lands) {
        if (main == null || lands == null || lands.size() != BASIC_LANDS.size()) {
            throw new RoomException("bad_message", "main and five land counts are required.");
        }
        Deck deck = new Deck(name);
        Set<Integer> used = addPoolCards(deck, main);
        for (int i = 0; i < pool.size(); i++) {
            if (!used.contains(i)) {
                deck.getOrCreate(DeckSection.Sideboard).add(pool.get(i));
            }
        }
        for (int c = 0; c < BASIC_LANDS.size(); c++) {
            Integer n = lands.get(c);
            if (n == null || n < 0 || n > MAX_BASIC_LANDS) {
                throw new RoomException("bad_deck", "Between 0 and " + MAX_BASIC_LANDS + " of each basic land.");
            }
            if (n > 0) {
                deck.getMain().add(basicLand(BASIC_LANDS.get(c)), n);
            }
            deck.getOrCreate(DeckSection.Sideboard).add(basicLand(BASIC_LANDS.get(c)), SIDEBOARD_BASIC_LANDS);
        }
        return deck;
    }

    /** Forge's suggestion for the basic lands of a deck with these pool cards, as in its desktop deck editor. */
    ServerMessage.SuggestedLands suggestLands(List<Integer> main) {
        if (main == null) {
            throw new RoomException("bad_message", "main is required.");
        }
        Deck deck = new Deck();
        addPoolCards(deck, main);
        Map<ManaCostShard, Integer> lands = DeckgenUtil.suggestBasicLandCount(deck);
        return new ServerMessage.SuggestedLands(List.of( // same order as BASIC_LANDS
                lands.get(ManaCostShard.WHITE),
                lands.get(ManaCostShard.BLUE),
                lands.get(ManaCostShard.BLACK),
                lands.get(ManaCostShard.RED),
                lands.get(ManaCostShard.GREEN)));
    }

    /** The deck Forge's AI would build from this pool (phase 061); the same seed gives the same deck. */
    ServerMessage.SuggestedDeck suggestDeck(long seed) {
        try {
            DeckSuggestion s = DeckSuggestion.of(pool, landSetCode, seed, BASIC_LANDS, cube);
            return new ServerMessage.SuggestedDeck(s.main(), s.lands());
        } catch (RuntimeException e) { // Forge gives up on pools it finds no two colours in
            System.err.println("Forge could not suggest a deck: " + e);
            throw new RoomException("no_suggestion", "Forge could not build a deck from this pool.");
        }
    }

    /** Puts the pool cards with these indices into the main deck; returns the indices, each allowed once. */
    private Set<Integer> addPoolCards(Deck deck, List<Integer> main) {
        Set<Integer> used = new HashSet<>();
        for (Integer i : main) {
            if (i == null || i < 0 || i >= pool.size() || !used.add(i)) {
                throw new RoomException("bad_deck", "The deck names a card that is not in your pool.");
            }
            deck.getMain().add(pool.get(i));
        }
        return used;
    }

    private PaperCard basicLand(String name) {
        PaperCard card = landSetCode == null
                ? null
                : FModel.getMagicDb().getCommonCards().getCard(name, landSetCode);
        return card != null ? card : FModel.getMagicDb().getCommonCards().getCard(name);
    }
}
