package forgetable.gateway.deck;

import forgetable.gateway.Config;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses a plain-text deck list into card names and counts. Knows nothing about cards:
 * whether a name exists is decided by Forge (see ForgeDecks).
 *
 * Accepted lines: "4 Lightning Bolt", "4x Lightning Bolt", "Lightning Bolt" (= 1),
 * an optional trailing "(SET) 123" is ignored, and a single "/" with spaces around it becomes Forge's " // " between the
 * halves of a split, room or adventure card ("Roaring Furnace / Steaming Sauna"). A slash without spaces stays: Forge
 * has names like "Summon: Choco/Mog". Empty lines and lines starting with
 * '#' or '//' are skipped. A line "Sideboard" (or "Sideboard:") switches to the sideboard, a line "Commander"
 * to the commander section (phase 039), a line "Signature Spell" to an Oathbreaker deck's signature spell (phase 043);
 * "Deck"/"Main"/"Mainboard" switches back to the main deck.
 */
public final class DeckText {

    /** One parsed line. A Java "record" is a small immutable data class with generated getters. */
    public record Entry(int count, String name) {}

    /**
     * commander = the deck's commander (or two partners, or an Oathbreaker deck's oathbreaker); signatureSpell = an
     * Oathbreaker deck's signature spell. Both empty for a deck without a commander. Forge puts both into its Commander
     * section and tells them apart by card type, so a signature spell under "Commander" works as well.
     */
    public record Parsed(List<Entry> main, List<Entry> sideboard, List<Entry> commander, List<Entry> signatureSpell) {
        public boolean isCommanderDeck() {
            return !commander.isEmpty() || !signatureSpell.isEmpty();
        }

        /** All cards of the list, sideboard and commander included. A long: the sum of a few lines can exceed an int. */
        public long cardCount() {
            long total = 0;
            for (List<Entry> section : List.of(main, sideboard, commander, signatureSpell)) {
                for (Entry e : section) {
                    total += e.count();
                }
            }
            return total;
        }
    }

    private static final Pattern LINE =
            Pattern.compile("^(?:(\\d+)\\s*[xX]?\\s+)?(.+?)(?:\\s+\\([A-Za-z0-9]{2,6}\\)(?:\\s+\\S+)?)?$");

    /** A lone "/" between two name halves, with spaces around it; "//" and "Choco/Mog" do not match. */
    private static final Pattern SINGLE_SLASH = Pattern.compile("\\s+/\\s+");

    private DeckText() {}

    /**
     * For a deck text from a client: like {@link #parse(String)}, but a deck with more than maxCards cards
     * (FT_MAX_DECK_CARDS) is refused. No game rule: Forge makes an object of every card, and the memory belongs to all
     * rooms.
     */
    public static Parsed parse(String text, int maxCards) {
        Parsed parsed = parse(text);
        if (parsed.cardCount() > maxCards) {
            throw new IllegalArgumentException("A deck can have at most " + maxCards
                    + " cards on this server, main deck, sideboard and commander together.");
        }
        return parsed;
    }

    /** A deck text from a client (null = empty), with the server's limit FT_MAX_DECK_CARDS. */
    public static Parsed parseClientText(String text) {
        return parse(text == null ? "" : text, Config.maxDeckCards());
    }

    public static Parsed parse(String text) {
        List<Entry> main = new ArrayList<>();
        List<Entry> side = new ArrayList<>();
        List<Entry> commander = new ArrayList<>();
        List<Entry> signature = new ArrayList<>();
        List<Entry> current = main;
        int lineNo = 0;
        for (String raw : text.split("\\R")) {
            lineNo++;
            String line = raw.strip();
            if (line.isEmpty() || line.startsWith("#") || line.startsWith("//")) {
                continue;
            }
            String header =
                    line.endsWith(":") ? line.substring(0, line.length() - 1).strip() : line;
            if (header.equalsIgnoreCase("sideboard")) {
                current = side;
                continue;
            }
            if (header.equalsIgnoreCase("commander")) {
                current = commander;
                continue;
            }
            if (header.equalsIgnoreCase("signature spell")) {
                current = signature;
                continue;
            }
            if (header.equalsIgnoreCase("deck")
                    || header.equalsIgnoreCase("main")
                    || header.equalsIgnoreCase("mainboard")) {
                current = main;
                continue;
            }
            Matcher m = LINE.matcher(line);
            if (!m.matches()) {
                throw new IllegalArgumentException("Line " + lineNo + " is not a deck entry: " + raw);
            }
            int count;
            try {
                count = m.group(1) == null ? 1 : Integer.parseInt(m.group(1));
            } catch (NumberFormatException e) { // more than an int can hold
                throw new IllegalArgumentException("Line " + lineNo + " has too many cards: " + raw, e);
            }
            if (count <= 0) {
                throw new IllegalArgumentException("Line " + lineNo + " has count 0: " + raw);
            }
            String name = SINGLE_SLASH.matcher(m.group(2).strip()).replaceAll(" // ");
            current.add(new Entry(count, name));
        }
        return new Parsed(List.copyOf(main), List.copyOf(side), List.copyOf(commander), List.copyOf(signature));
    }
}
