package forgetable.gateway.deck;

import forge.StaticData;
import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckSection;
import forge.game.GameFormat;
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
