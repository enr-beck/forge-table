package forgetable.gateway.deck;

import forge.StaticData;
import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckSection;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Turns a parsed text list into a Forge Deck. Requires ForgeBootstrap.init() first. */
public final class ForgeDecks {

    /** A lone "/" with no slash right before or after it, and the spaces around it. */
    private static final Pattern LONE_SLASH = Pattern.compile("\\s*(?<!/)/(?!/)\\s*");

    private ForgeDecks() {}

    /**
     * The name under which Forge knows the card, or null if it knows none. A name Forge does not know is tried once more
     * with its lone "/" as " // ", the way Forge names the halves of split and room cards: "Roaring Furnace/Steaming
     * Sauna" is found as "Roaring Furnace // Steaming Sauna". Forge decides both times, so a real name with a slash
     * ("Summon: Choco/Mog") is found as it is.
     */
    public static String knownName(String name) {
        if (StaticData.instance().getCommonCards().getCard(name) != null) {
            return name;
        }
        String halves = LONE_SLASH.matcher(name).replaceAll(" // ");
        if (!halves.equals(name) && StaticData.instance().getCommonCards().getCard(halves) != null) {
            return halves;
        }
        return null;
    }

    public static Deck fromFile(Path file) throws IOException {
        String name = file.getFileName().toString().replaceFirst("\\.[^.]+$", "");
        return fromText(name, Files.readString(file, StandardCharsets.UTF_8));
    }

    public static Deck fromText(String deckName, String text) {
        DeckText.Parsed parsed = DeckText.parse(text);
        List<String> unknown = new ArrayList<>();
        Deck deck = new Deck(deckName);
        addAll(deck.getMain(), parsed.main(), unknown);
        if (!parsed.sideboard().isEmpty()) {
            addAll(deck.getOrCreate(DeckSection.Sideboard), parsed.sideboard(), unknown);
        }
        if (parsed.isCommanderDeck()) {
            addAll(deck.getOrCreate(DeckSection.Commander), parsed.commander(), unknown);
            // Forge keeps an Oathbreaker deck's signature spell in the Commander section too (Deck.getSignatureSpell).
            addAll(deck.getOrCreate(DeckSection.Commander), parsed.signatureSpell(), unknown);
        }
        if (!unknown.isEmpty()) {
            throw new IllegalArgumentException(
                    "Unknown cards in deck '" + deckName + "': " + String.join(", ", unknown));
        }
        return deck;
    }

    private static void addAll(CardPool pool, List<DeckText.Entry> entries, List<String> unknown) {
        for (DeckText.Entry e : entries) {
            String name = knownName(e.name());
            if (name == null) {
                unknown.add(e.name());
                continue;
            }
            pool.add(name, e.count());
        }
    }
}
