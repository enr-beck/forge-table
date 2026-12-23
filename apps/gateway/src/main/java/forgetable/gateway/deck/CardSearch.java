package forgetable.gateway.deck;

import forge.StaticData;
import forge.card.CardDb;
import forge.card.CardRules;
import forge.game.GameFormat;
import forge.game.GameType;
import forge.item.PaperCard;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftCard;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.function.Predicate;

/**
 * Card search for the deck editor (phase 016): looks through Forge's card database, one printing per
 * card name (the one Forge prefers). What the typed text finds is up to CardQuery (plain text or
 * Forge's search shortcuts); which cards a format allows is Forge's own filter. Requires ForgeBootstrap.init().
 */
public final class CardSearch {

    /** Longer queries are cut to this length (all filter buttons at once stay below it; keeps the scan cheap). */
    static final int MAX_QUERY_LENGTH = 500;

    /** cards = at most limit results from offset on; more = there are more matches after them; total = all matches. */
    public record Result(List<DraftCard> cards, boolean more, int total) {}

    private CardSearch() {}

    /**
     * @param query  plain text or search shortcuts, see CardQuery, case-insensitive ("" = every card)
     * @param colors letters of WUBRG and C (colourless); a card matches if it has any of them; "" = all
     * @param format a format from {@link DeckFormats#names()}, or null for all cards
     * @param offset how many matches to skip (the ones sent before)
     * @param limit  most cards to return
     * @param images image ids for the results; null = images switched off
     * @param germanNames also find cards by their German name, and sort by it
     * @throws IllegalArgumentException for an unknown format
     */
    public static Result search(
            String query, String colors, String format, int offset, int limit, ImageRegistry images) {
        return search(query, colors, format, null, offset, limit, images, false);
    }

    /**
     * As above, but only the cards suggested for a deck's commander (phase 079), the most played ones first.
     *
     * @param suggestions from {@link CommanderSuggestions#forDeck}, or null for every card
     * @param germanNames also find cards by their German name, and sort by it
     */
    public static Result search(
            String query,
            String colors,
            String format,
            CommanderSuggestions.Suggestions suggestions,
            int offset,
            int limit,
            ImageRegistry images,
            boolean germanNames) {
        CardQuery wantedText = new CardQuery(normalise(query), germanNames);
        String wanted = colors == null ? "" : colors.toUpperCase(Locale.ROOT);
        Predicate<PaperCard> allowed = allowedIn(format);
        List<PaperCard> matches = new ArrayList<>();
        CardDb db = StaticData.instance().getCommonCards();
        for (PaperCard card : db.getUniqueCards()) {
            if (!matchesColors(card.getRules(), wanted) || !allowed.test(card)) {
                continue;
            }
            if (suggestions != null && suggestions.decksWith(card) == 0) {
                continue;
            }
            PaperCard match = matchingPrinting(db, card, wantedText);
            if (match != null) {
                matches.add(match);
            }
        }
        // Names that start with the query first ("bolt" finds "Bolt Bend" before "Lightning Bolt"), then A-Z.
        String nameStart = wantedText.nameStart();
        // Collator = alphabetical order of a language: in German "Ä" stands next to "A", not after "Z".
        Comparator<Object> alphabet =
                germanNames ? Collator.getInstance(Locale.GERMAN) : Comparator.comparing(Object::toString);
        Comparator<PaperCard> order = Comparator.comparing(
                        (PaperCard c) -> !startsWith(c.getRules(), nameStart, germanNames))
                .thenComparing(c -> germanNames ? GermanNames.of(c.getRules()) : c.getName(), alphabet);
        if (suggestions != null) {
            order = Comparator.comparingInt(suggestions::decksWith).reversed().thenComparing(order);
        }
        matches.sort(order);
        List<DraftCard> out = new ArrayList<>();
        int from = Math.min(Math.max(0, offset), matches.size());
        int to = (int) Math.min((long) from + limit, matches.size());
        for (PaperCard card : matches.subList(from, to)) {
            out.add(DraftCards.of(card, images));
        }
        return new Result(out, matches.size() > to, matches.size());
    }

    private static boolean startsWith(CardRules rules, String start, boolean germanNames) {
        return rules.getName().toLowerCase(Locale.ROOT).startsWith(start)
                || (germanNames && GermanNames.anyFace(rules, name -> name.startsWith(start)));
    }

    /** The preferred printing if it matches, for a set or rarity ("s:fdn") else any other that does; null = none. */
    private static PaperCard matchingPrinting(CardDb db, PaperCard preferred, CardQuery query) {
        if (query.matches(preferred)) {
            return preferred;
        }
        if (query.aboutPrinting()) {
            for (PaperCard printing : db.getAllCards(preferred.getName())) {
                if (query.matches(printing)) {
                    return printing;
                }
            }
        }
        return null;
    }

    /** Forge's own filter for the cards of a format; null = every card. Requires a name from DeckFormats.names(). */
    private static Predicate<PaperCard> allowedIn(String format) {
        if (format == null) {
            return card -> true;
        }
        // Commander, Brawl, Oathbreaker and Tiny Leaders are no GameFormats; their card pool is part of DeckFormat.
        GameType commanderType = DeckFormats.commanderType(format);
        if (commanderType != null) {
            Predicate<PaperCard> legal = commanderType.getDeckFormat().isLegalCardPredicate();
            GameFormat pool = DeckFormats.extraPool(format);
            return pool == null ? legal : legal.and(pool.getFilterRules());
        }
        GameFormat gameFormat = DeckFormats.find(format);
        if (gameFormat == null) {
            throw new IllegalArgumentException("Unknown format: " + format);
        }
        return gameFormat.getFilterRules();
    }

    static String normalise(String query) {
        String q = query == null ? "" : query.strip().toLowerCase(Locale.ROOT);
        return q.length() > MAX_QUERY_LENGTH ? q.substring(0, MAX_QUERY_LENGTH) : q;
    }

    private static boolean matchesColors(CardRules rules, String wanted) {
        if (wanted.isEmpty()) {
            return true;
        }
        String has = CardColors.letters(rules.getColor());
        if (has.isEmpty()) {
            return wanted.indexOf('C') >= 0;
        }
        for (char c : has.toCharArray()) {
            if (wanted.indexOf(c) >= 0) {
                return true;
            }
        }
        return false;
    }
}
