package forgetable.gateway.deck;

import forge.StaticData;
import forge.deck.DeckFormat;
import forge.deck.io.CardThemedMatrixIO;
import forge.game.GameType;
import forge.item.PaperCard;
import forge.item.PaperCardPredicates;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

/**
 * Cards that are often played with a commander, for the deck editor (phase 079). The numbers are Forge's: it ships, for
 * about 1000 commanders, how many decks play which card (res/deckgendecks, made for its own generated decks). Forge
 * knows nothing about the other commanders; for those EDHREC is asked if the host allows it (phase 083), else the cards
 * count that are played with the known commanders of the same colours.
 *
 * <p>Read at the first question and kept in memory (2 to 4 s, about 20 MB), not at the start: many gateways never need
 * it (phase 062). Requires ForgeBootstrap.init().
 */
public final class CommanderSuggestions {

    /**
     * The answer for one deck. commanders = the deck's commanders the numbers are about; withoutData = those Forge has
     * no numbers for (if commanders is empty, the numbers are about their colours). sources = the pages of edhrec.com
     * numbers were taken from; empty = all of them are Forge's.
     */
    public record Suggestions(
            List<String> commanders,
            List<String> withoutData,
            List<String> sources,
            Map<String, Integer> decks,
            Predicate<PaperCard> fits) {

        /** In how many decks this card is played with the commander, only to compare cards; 0 = not suggested. */
        int decksWith(PaperCard card) {
            return fits.test(card) ? decks.getOrDefault(card.getName(), 0) : 0;
        }
    }

    /** Forge's data: commander's name -> the cards played with it, each with its number of decks. */
    private static final Map<DeckFormat, Map<String, List<Map.Entry<PaperCard, Integer>>>> CACHE = new HashMap<>();

    /** null = not asked; so are the tests, which must not depend on a website. */
    private static volatile Edhrec edhrec;

    private CommanderSuggestions() {}

    /** Asks this website about commanders Forge has no data for (the gateway's start calls it, see Config). */
    public static void useWebsite(Edhrec website) {
        edhrec = website;
    }

    /**
     * @param commanders names of the deck's commanders; names Forge does not know are left out
     * @param inDeck     names of the cards the deck already has: not suggested again
     * @param format     the deck's format (a name from DeckFormats) or null; Oathbreaker has its own data in Forge
     */
    public static Suggestions forDeck(List<String> commanders, List<String> inDeck, String format) {
        GameType type = DeckFormats.commanderType(format);
        DeckFormat rules = type == null ? DeckFormat.Commander : type.getDeckFormat();
        // Brawl and Tiny Leaders have no data of their own, Forge takes Commander's for Tiny Leaders as well.
        Map<String, List<Map.Entry<PaperCard, Integer>>> data =
                data(rules == DeckFormat.Oathbreaker ? DeckFormat.Oathbreaker : DeckFormat.Commander);

        List<PaperCard> cards = new ArrayList<>();
        List<String> withData = new ArrayList<>();
        List<String> withoutData = new ArrayList<>();
        List<String> sources = new ArrayList<>();
        Map<String, Integer> decks = new HashMap<>();
        for (String name : commanders) {
            PaperCard commander = find(name);
            if (commander == null) {
                continue;
            }
            cards.add(commander);
            List<Map.Entry<PaperCard, Integer>> played = data.get(commander.getName());
            Edhrec.Page page = played == null ? askWebsite(commander, rules) : null;
            if (played != null) {
                withData.add(commander.getName());
                addAll(decks, played);
            } else if (page != null) {
                withData.add(commander.getName());
                sources.add(page.page());
                page.cards().forEach((card, weight) -> decks.merge(card, weight, Integer::sum));
            } else {
                withoutData.add(commander.getName());
            }
        }
        if (withData.isEmpty() && !cards.isEmpty()) {
            byte colors = identity(cards);
            data.forEach((name, played) -> {
                PaperCard known = find(name);
                if (known != null && identity(List.of(known)) == colors) {
                    addAll(decks, played);
                }
            });
        }

        Set<String> have = new HashSet<>();
        for (PaperCard commander : cards) {
            have.add(commander.getName());
        }
        for (String name : inDeck) {
            PaperCard card = find(name);
            if (card != null) {
                have.add(card.getName());
            }
        }
        // Partners' data also holds cards of other partners' colours, so Forge's colour identity rule decides.
        Predicate<PaperCard> fits = rules.isLegalCardForCommanderPredicate(cards)
                .and(PaperCardPredicates.NOT_TRUE_BASIC_LAND)
                .and(card -> !have.contains(card.getName()));
        return new Suggestions(withData, withoutData, sources, decks, fits);
    }

    /** Only for real commanders, so that nobody can make the gateway ask for any card; EDHREC has no Oathbreaker pages. */
    private static Edhrec.Page askWebsite(PaperCard commander, DeckFormat rules) {
        Edhrec website = edhrec;
        if (website == null
                || rules == DeckFormat.Oathbreaker
                || !DeckFormat.Commander.isLegalCommander(commander.getRules())) {
            return null;
        }
        return website.cardsFor(commander.getName());
    }

    private static PaperCard find(String name) {
        String known = name == null ? null : ForgeDecks.knownName(name);
        return known == null ? null : StaticData.instance().getCommonCards().getCard(known);
    }

    private static byte identity(List<PaperCard> cards) {
        byte colors = 0;
        for (PaperCard card : cards) {
            colors |= card.getRules().getColorIdentity().getColor();
        }
        return colors;
    }

    private static void addAll(Map<String, Integer> decks, List<Map.Entry<PaperCard, Integer>> played) {
        for (Map.Entry<PaperCard, Integer> card : played) {
            // merge = put the number, or add it to the one that is there.
            decks.merge(card.getKey().getName(), card.getValue(), Integer::sum);
        }
    }

    /** synchronized: a second question meanwhile waits for the first one's reading instead of reading again. */
    private static synchronized Map<String, List<Map.Entry<PaperCard, Integer>>> data(DeckFormat format) {
        return CACHE.computeIfAbsent(format, f -> {
            long t0 = System.currentTimeMillis();
            // Not CardRelationMatrixGenerator.initialize: without the file that one would write a new one into res/.
            Map<String, List<Map.Entry<PaperCard, Integer>>> read = CardThemedMatrixIO.loadMatrix(f.toString());
            System.out.printf("Forge's card suggestions for %s read in %d ms%n", f, System.currentTimeMillis() - t0);
            return read == null ? Map.of() : read;
        });
    }
}
