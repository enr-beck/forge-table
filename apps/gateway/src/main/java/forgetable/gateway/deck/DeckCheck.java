package forgetable.gateway.deck;

import forge.StaticData;
import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckProxy;
import forge.deck.DeckSection;
import forge.game.GameFormat;
import forge.game.GameType;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.List;

/**
 * Legality of a deck text list for the deck editor (phase 016). Every verdict is Forge's:
 * card names from Forge's card database, deck size, copies and sideboard size from
 * DeckFormat.Constructed, sets and banned/restricted cards from the format (GameFormat).
 * Requires ForgeBootstrap.init().
 */
public final class DeckCheck {

    private DeckCheck() {}

    /** format null = only parse the list and look up the card names. */
    public static ServerMessage.DeckCheck check(int checkId, String text, String format) {
        List<String> problems = new ArrayList<>();
        DeckText.Parsed parsed;
        try {
            parsed = DeckText.parse(text == null ? "" : text);
        } catch (IllegalArgumentException e) {
            problems.add(e.getMessage());
            return new ServerMessage.DeckCheck(checkId, format, false, 0, 0, List.of(), problems);
        }
        List<String> unknown = new ArrayList<>();
        Deck deck = new Deck("deck");
        addKnown(deck.getMain(), parsed.main(), unknown);
        if (!parsed.sideboard().isEmpty()) {
            addKnown(deck.getOrCreate(DeckSection.Sideboard), parsed.sideboard(), unknown);
        }
        if (format != null) {
            GameFormat gameFormat = DeckFormats.find(format);
            if (gameFormat == null) {
                problems.add("Unknown format: " + format);
            } else {
                // DeckFormat answers with the end of a sentence ("should have at least 60 cards").
                String size = DeckFormat.Constructed.getDeckConformanceProblem(deck);
                if (size != null) {
                    problems.add("The deck " + size);
                }
                String legality = gameFormat.getDeckConformanceProblem(deck);
                if (legality != null) {
                    problems.add(legality);
                }
            }
        }
        return new ServerMessage.DeckCheck(
                checkId,
                format,
                unknown.isEmpty() && problems.isEmpty(),
                count(parsed.main()),
                count(parsed.sideboard()),
                unknown,
                problems);
    }

    /**
     * The formats from {@link DeckFormats#names()} in which Forge finds no problem with the deck (phase 024):
     * the same checks as {@link #check} with a format, so the deck list and the editor always agree.
     * Empty when the list cannot be read or has cards Forge does not know.
     */
    public static List<String> legalFormats(String text) {
        return legality(text).formats();
    }

    /**
     * Legal formats plus Forge's reasons for the others (phase 038), the same checks as {@link #check}.
     * formats = legal formats in Forge's order; unknownCards = names Forge does not know; problems = what fails in
     * every format (unreadable list, deck size, copies, sideboard size: DeckFormat.Constructed); formatProblems =
     * GameFormat's text for each format whose own rules fail (sets, banned and restricted cards), checked with the
     * cards Forge knows. A format is legal only when none of the three name a problem for it.
     */
    public static Legality legality(String text) {
        DeckText.Parsed parsed;
        try {
            parsed = DeckText.parse(text == null ? "" : text);
        } catch (IllegalArgumentException e) {
            return new Legality(List.of(), List.of(), List.of(e.getMessage()), List.of());
        }
        List<String> unknown = new ArrayList<>();
        Deck deck = new Deck("deck");
        addKnown(deck.getMain(), parsed.main(), unknown);
        if (!parsed.sideboard().isEmpty()) {
            addKnown(deck.getOrCreate(DeckSection.Sideboard), parsed.sideboard(), unknown);
        }
        // Deck size, copies and sideboard size are the same for every format: check them once.
        List<String> problems = new ArrayList<>();
        String size = DeckFormat.Constructed.getDeckConformanceProblem(deck);
        if (size != null) {
            problems.add("The deck " + size);
        }
        boolean deckFine = unknown.isEmpty() && problems.isEmpty();
        List<String> legal = new ArrayList<>();
        List<ServerMessage.FormatProblem> formatProblems = new ArrayList<>();
        for (String name : DeckFormats.names()) {
            GameFormat gameFormat = DeckFormats.find(name);
            if (gameFormat == null) {
                continue;
            }
            String problem = gameFormat.getDeckConformanceProblem(deck);
            if (problem != null) {
                formatProblems.add(new ServerMessage.FormatProblem(name, problem));
            } else if (deckFine) {
                legal.add(name);
            }
        }
        return new Legality(legal, unknown, problems, formatProblems);
    }

    /** Result of {@link #legality}; the fields as in ServerMessage.LegalFormats. */
    public record Legality(
            List<String> formats,
            List<String> unknownCards,
            List<String> problems,
            List<ServerMessage.FormatProblem> formatProblems) {}

    /**
     * The deck's colours as letters of WUBRG (phase 035), from Forge's DeckProxy as in Forge's deck lists and in
     * PreconDecks: the colours of the main deck's cards Forge knows. "" = colourless or the list cannot be read.
     */
    public static String colors(String text) {
        DeckText.Parsed parsed;
        try {
            parsed = DeckText.parse(text == null ? "" : text);
        } catch (IllegalArgumentException e) {
            return "";
        }
        Deck deck = new Deck("deck");
        addKnown(deck.getMain(), parsed.main(), new ArrayList<>());
        return CardColors.letters(new DeckProxy(deck, "Deck", GameType.Constructed, null).getColor());
    }

    private static void addKnown(CardPool pool, List<DeckText.Entry> entries, List<String> unknown) {
        for (DeckText.Entry e : entries) {
            if (StaticData.instance().getCommonCards().getCard(e.name()) == null) {
                if (!unknown.contains(e.name())) {
                    unknown.add(e.name());
                }
                continue;
            }
            pool.add(e.name(), e.count());
        }
    }

    private static int count(List<DeckText.Entry> entries) {
        int n = 0;
        for (DeckText.Entry e : entries) {
            n += e.count();
        }
        return n;
    }
}
