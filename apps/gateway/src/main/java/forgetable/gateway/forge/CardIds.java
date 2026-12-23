package forgetable.gateway.forge;

import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.player.PlayerView;
import forge.game.zone.ZoneType;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The numbers under which ONE viewer (a player, or all spectators) knows the cards (phase 087). The only place that
 * translates between Forge's card ids and the ids of the protocol, in both directions.
 * <p>
 * A card the viewer may identify has Forge's id. That id stays the same in every zone and follows the order of the
 * deck list, so for any other card it would tell which card lies there: such a card gets a substitute, a negative
 * number counted up per viewer. It stays the same while the card lies hidden in the same place, and a card hidden
 * again later gets a new one.
 * <p>
 * Not Forge's own number for this (CardView.getHiddenId): it is missing for some face-down cards, and then the method
 * answers with the real id; a card cast face down does not always get a new one; and it is the same for all viewers.
 * It is only used here to notice that a card was turned face down again.
 * <p>
 * Java note: "synchronized" lets only one thread at a time into these methods; states are made on several threads.
 */
final class CardIds {

    /** Far below Forge's ids, which count up from 1, and below the few negative ones of its helper cards (-1, …). */
    private static final int FIRST_SUBSTITUTE = -1_000_001;

    /** Forge's ids in its texts: "Grizzly Bears (57)", "Face-down card (H3)". */
    private static final Pattern ID_IN_TEXT = Pattern.compile(" ?\\((H?)(\\d+)\\)");

    /** Where a hidden card lies. Card ids start again in the next game of a match, so the game belongs to it. */
    private record Place(int gameId, int cardId, ZoneType zone) {}

    /** usedAt: the clock when the number was last given out, see dropUnusedSince. */
    private record Substitute(int number, int hiddenId, long usedAt) {}

    private final Supplier<GameView> game;
    /** Whether this viewer may know which card it is; decided by Forge's visibility (ViewProjector). */
    private final Predicate<CardView> mayIdentify;

    private final Map<Place, Substitute> substitutes = new HashMap<>();
    private int next = FIRST_SUBSTITUTE;
    private long clock;

    CardIds(Supplier<GameView> game, Predicate<CardView> mayIdentify) {
        this.game = game;
        this.mayIdentify = mayIdentify;
    }

    static boolean isSubstitute(int id) {
        return id <= FIRST_SUBSTITUTE;
    }

    /** Forge's card -> the id this viewer gets for it. */
    synchronized int idOf(CardView c) {
        Place place = place(c);
        Substitute known = substitutes.get(place);
        CardView now = c;
        // Forge also hands out copies of a card as it was a moment ago (e.g. as the source of an ability). The card as
        // it lies there now decides; looked up only when the two can differ in a way that matters.
        if (known != null || !mayIdentify.test(c)) {
            now = asItLiesNow(c);
        }
        if (mayIdentify.test(now)) {
            substitutes.remove(place); // hidden again later = a new number
            return c.getId();
        }
        int hiddenId = now.getHiddenId();
        int number = known != null && known.hiddenId() == hiddenId ? known.number() : next--;
        substitutes.put(place, new Substitute(number, hiddenId, ++clock));
        return number;
    }

    /** The id a client sent -> whether it means this card. Never gives out a new number. */
    synchronized boolean means(int id, CardView c) {
        if (mayIdentify.test(c)) {
            return c.getId() == id;
        }
        Substitute known = substitutes.get(place(c));
        return known != null && known.number() == id;
    }

    /** The time now, for dropUnusedSince. */
    synchronized long now() {
        return clock;
    }

    /**
     * After a whole state was made: forgets the cards that were not part of it, so that a card that left its place gets
     * a new number when it comes back. Numbers another thread gave out meanwhile stay.
     */
    synchronized void dropUnusedSince(long start) {
        substitutes.values().removeIf(s -> s.usedAt() <= start);
    }

    /**
     * Forge's text for this viewer: without the ids behind hidden cards, "Face-down creature (57)" -> "Face-down
     * creature". "(H3)" always goes, as Forge writes the real id there when the card has no hidden number.
     */
    synchronized String text(String text) {
        if (text == null || text.indexOf('(') < 0) {
            return text;
        }
        // Java note: a Matcher walks over the places where the pattern fits.
        Matcher m = ID_IN_TEXT.matcher(text);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            boolean drop = !m.group(1).isEmpty() || isHidden(m.group(2));
            m.appendReplacement(out, drop ? "" : Matcher.quoteReplacement(m.group()));
        }
        return m.appendTail(out).toString();
    }

    /** Whether a card with this id lies in front of everybody without this viewer knowing which one it is. */
    private boolean isHidden(String digits) {
        GameView current = game.get();
        if (current == null || current.getPlayers() == null || digits.length() > 9) {
            return false;
        }
        int id = Integer.parseInt(digits);
        for (Place place : substitutes.keySet()) {
            if (place.cardId() == id && place.gameId() == current.getId()) {
                return true;
            }
        }
        for (PlayerView p : current.getPlayers()) {
            for (ZoneType zone : new ZoneType[] {ZoneType.Battlefield, ZoneType.Exile}) {
                for (CardView c : p.getCards(zone)) {
                    if (c.getId() == id) {
                        return !mayIdentify.test(c);
                    }
                }
            }
        }
        return false;
    }

    private Place place(CardView c) {
        GameView current = game.get();
        return new Place(current == null ? 0 : current.getId(), c.getId(), c.getZone());
    }

    /** The card with this id in the same zone of the game; the given one if it is not found there (e.g. a spell). */
    private CardView asItLiesNow(CardView c) {
        GameView current = game.get();
        if (current == null || current.getPlayers() == null || c.getZone() == null) {
            return c;
        }
        for (PlayerView p : current.getPlayers()) {
            for (CardView other : p.getCards(c.getZone())) {
                if (other.getId() == c.getId()) {
                    return other;
                }
            }
        }
        return c;
    }
}
