package forgetable.gateway.draft;

import forge.StaticData;
import forge.card.ICardFace;
import forge.deck.CardPool;
import forge.item.PaperCard;
import forgetable.gateway.deck.DeckText;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.protocol.DraftCube;
import forgetable.gateway.protocol.DraftLogCube;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * A cube: a list of cards to draft from instead of the boosters of a set. Dealt like a real one: the whole list is
 * shuffled (with the draft seed) and split into packs of {@link #PACK} cards, so every card turns up at most as often
 * as it is in the list.
 *
 * Forge's own cube packs (UnOpenedProduct with a limited pool) are not used: they never put two copies of a card
 * into one pack and can therefore deal more copies than the list has when the cube runs low.
 */
public final class Cube {

    /** Cards per pack, as in Forge's cube booster (SealedTemplate.genericNoSlotBooster). */
    public static final int PACK = 15;

    private static final int MAX_SEATS = 8;

    /** A list that cannot be used; the message goes to the host. */
    public static final class CubeException extends RuntimeException {
        CubeException(String message) {
            super(message);
        }
    }

    private final String id;
    private final String name;
    private final List<PaperCard> cards;
    private final List<String> leftOut;
    /** True for the cube of a pick log: its cards are already in the order they were dealt. */
    private final boolean dealt;

    private Cube(String id, String name, List<PaperCard> cards, List<String> leftOut, boolean dealt) {
        this.id = id;
        this.name = name;
        this.cards = List.copyOf(cards);
        this.leftOut = List.copyOf(leftOut);
        this.dealt = dealt;
    }

    /** One of Forge's cubes. */
    static Cube ofForge(String id, CardPool pool) {
        List<PaperCard> cards = new ArrayList<>();
        Set<String> leftOut = new LinkedHashSet<>();
        for (Map.Entry<PaperCard, Integer> e : pool) {
            add(cards, leftOut, e.getKey(), e.getValue());
        }
        return new Cube(id, id, cards, new ArrayList<>(leftOut), false);
    }

    /**
     * An own list, one card per line as for a deck; only its main part counts.
     *
     * @throws CubeException if Forge does not know a card, or the list has more than maxCards
     */
    public static Cube fromText(String name, String text, int maxCards) {
        DeckText.Parsed parsed;
        try {
            parsed = DeckText.parse(text == null ? "" : text);
        } catch (IllegalArgumentException e) { // also a count too large for an int
            throw new CubeException("The cube cannot be read: " + e.getMessage());
        }
        long total = parsed.main().stream().mapToLong(DeckText.Entry::count).sum();
        if (total > maxCards) {
            throw new CubeException("A cube has at most " + maxCards + " cards, this one has " + total + ".");
        }
        List<PaperCard> cards = new ArrayList<>();
        Set<String> leftOut = new LinkedHashSet<>();
        Set<String> unknown = new LinkedHashSet<>();
        for (DeckText.Entry e : parsed.main()) {
            String known = ForgeDecks.knownName(e.name());
            if (known == null) {
                unknown.add(e.name());
            } else {
                add(cards, leftOut, StaticData.instance().getCommonCards().getCard(known), e.count());
            }
        }
        if (!unknown.isEmpty()) {
            throw new CubeException("Unknown cards in the cube: " + String.join(", ", unknown));
        }
        if (cards.isEmpty()) {
            throw new CubeException("The cube has no cards.");
        }
        return new Cube(null, cleanName(name), cards, new ArrayList<>(leftOut), false);
    }

    /** The cube of a pick log, or null if Forge no longer has one of its cards. */
    static Cube fromLog(DraftLogCube log) {
        List<PaperCard> cards = new ArrayList<>();
        for (String text : log.cards()) {
            PaperCard card = StaticData.instance().getCommonCards().getCard(text);
            if (card == null) {
                return null;
            }
            cards.add(card);
        }
        return new Cube(null, cleanName(log.name()), cards, List.of(), true);
    }

    private static String cleanName(String name) {
        String n = name == null ? "" : name.strip();
        if (n.isEmpty()) {
            return "Cube";
        }
        return n.length() > 60 ? n.substring(0, 60) : n;
    }

    private static void add(List<PaperCard> cards, Set<String> leftOut, PaperCard card, int count) {
        if (asksDuringDraft(card)) {
            leftOut.add(card.getName());
            return;
        }
        for (int i = 0; i < count; i++) {
            cards.add(card);
        }
    }

    /** Conspiracy's "draft matters" cards: Forge asks about them in its own windows, see DraftSets. */
    private static boolean asksDuringDraft(PaperCard card) {
        ICardFace face = card.getRules().getMainPart();
        return face.getDraftActions() != null
                && face.getDraftActions().iterator().hasNext();
    }

    public String name() {
        return name;
    }

    public int size() {
        return cards.size();
    }

    /** Seats the cube is enough for when each gets this many packs. */
    public int seatsFor(int packsPerSeat) {
        return Math.min(MAX_SEATS, cards.size() / (PACK * packsPerSeat));
    }

    /**
     * The cube's first packs for this seed. Pack n depends only on the seed and the list, not on how many are dealt.
     *
     * @throws CubeException if the cube has too few cards
     */
    List<List<PaperCard>> deal(long seed, int packs) {
        if (cards.size() < packs * PACK) {
            throw new CubeException("The cube has " + cards.size() + " cards, but " + packs * PACK
                    + " are needed for this many seats.");
        }
        List<PaperCard> order = new ArrayList<>(cards);
        if (!dealt) {
            Collections.shuffle(order, new Random(DraftSeeds.derive(seed, "cube")));
        }
        List<List<PaperCard>> out = new ArrayList<>();
        for (int n = 0; n < packs; n++) {
            out.add(List.copyOf(order.subList(n * PACK, (n + 1) * PACK)));
        }
        return out;
    }

    /** For the pick log: the cards dealt with this seed, in order. */
    DraftLogCube forLog(long seed, int packs) {
        List<String> names = new ArrayList<>();
        for (List<PaperCard> pack : deal(seed, packs)) {
            for (PaperCard c : pack) {
                names.add(c.getName() + "|" + c.getEdition() + "|" + c.getArtIndex());
            }
        }
        return new DraftLogCube(name, names);
    }

    public DraftCube asProtocol() {
        return new DraftCube(id, name, size(), seatsFor(DraftSetList.ROUNDS), seatsFor(SealedPools.BOOSTERS), leftOut);
    }
}
