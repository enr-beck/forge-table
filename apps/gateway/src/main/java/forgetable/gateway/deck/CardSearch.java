package forgetable.gateway.deck;

import forge.StaticData;
import forge.card.CardRules;
import forge.game.GameFormat;
import forge.game.GameType;
import forge.item.PaperCard;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftCard;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.function.Predicate;

/**
 * Card search for the deck editor (phase 016): looks through Forge's card database, one printing per
 * card name (the one Forge prefers). Matching is plain text search in what Forge has (name, type line,
 * rules text, colours); which cards a format allows is Forge's own filter. Requires ForgeBootstrap.init().
 */
public final class CardSearch {

    /** Longer queries are cut to this length (nobody types more; keeps the scan cheap). */
    static final int MAX_QUERY_LENGTH = 100;

    /** cards = at most limit results from offset on; more = there are more matches after them. */
    public record Result(List<DraftCard> cards, boolean more) {}

    private CardSearch() {}

    /**
     * @param query  text to find in name, type line or rules text, case-insensitive ("" = every card)
     * @param colors letters of WUBRG and C (colourless); a card matches if it has any of them; "" = all
     * @param format a format from {@link DeckFormats#names()}, or null for all cards
     * @param offset how many matches to skip (the ones sent before)
     * @param limit  most cards to return
     * @param images image ids for the results; null = images switched off
     * @throws IllegalArgumentException for an unknown format
     */
    public static Result search(
            String query, String colors, String format, int offset, int limit, ImageRegistry images) {
        String needle = normalise(query);
        String wanted = colors == null ? "" : colors.toUpperCase(Locale.ROOT);
        Predicate<PaperCard> allowed = allowedIn(format);
        List<PaperCard> matches = new ArrayList<>();
        for (PaperCard card : StaticData.instance().getCommonCards().getUniqueCards()) {
            if (matchesText(card.getRules(), needle) && matchesColors(card.getRules(), wanted) && allowed.test(card)) {
                matches.add(card);
            }
        }
        // Names that start with the query first ("bolt" finds "Bolt Bend" before "Lightning Bolt"), then A-Z.
        matches.sort(Comparator.comparing(
                        (PaperCard c) -> !c.getName().toLowerCase(Locale.ROOT).startsWith(needle))
                .thenComparing(PaperCard::getName));
        List<DraftCard> out = new ArrayList<>();
        int from = Math.min(Math.max(0, offset), matches.size());
        int to = (int) Math.min((long) from + limit, matches.size());
        for (PaperCard card : matches.subList(from, to)) {
            out.add(DraftCards.of(card, images));
        }
        return new Result(out, matches.size() > to);
    }

    /** Forge's own filter for the cards of a format; null = every card. Requires a name from DeckFormats.names(). */
    private static Predicate<PaperCard> allowedIn(String format) {
        if (format == null) {
            return card -> true;
        }
        // Commander, Brawl, Oathbreaker and Tiny Leaders are no GameFormats; their card pool is part of DeckFormat.
        GameType commanderType = DeckFormats.commanderType(format);
        if (commanderType != null) {
            return commanderType.getDeckFormat().isLegalCardPredicate();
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

    private static boolean matchesText(CardRules rules, String needle) {
        if (needle.isEmpty()) {
            return true;
        }
        return rules.getName().toLowerCase(Locale.ROOT).contains(needle)
                || rules.getType().toString().toLowerCase(Locale.ROOT).contains(needle)
                || (rules.getOracleText() != null
                        && rules.getOracleText().toLowerCase(Locale.ROOT).contains(needle));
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
