package forgetable.gateway.deck;

import forge.StaticData;
import forge.card.CardEdition;
import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckProxy;
import forge.deck.DeckSection;
import forge.game.GameType;
import forge.gamemodes.quest.QuestController;
import forge.item.PaperCard;
import forge.item.PreconDeck;
import forge.localinstance.properties.ForgeConstants;
import forge.util.storage.IStorage;
import forge.util.storage.StorageBase;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.protocol.ServerMessage;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Forge's preconstructed decks (phase 033): the quest precons (res/quest/precons) and the commander precons
 * (res/quest/commanderprecons), read through Forge's own storage classes. Everything shown about a deck comes from
 * Forge: name, description, edition, colours (DeckProxy) and legal formats (the same checks as DeckCheck). The decks Forge does not ship come from ExtraPrecons (phase 084).
 *
 * <p>Read once and kept in memory: {@link #warmUp()} starts that in the background when the gateway starts, so the
 * first client does not wait for the format checks (about 2 s). Requires ForgeBootstrap.init().
 */
public final class PreconDecks {

    /** One deck: what the list shows, and the text list a player or the AI gets when it is picked. */
    public record Entry(ServerMessage.Precon info, String text) {}

    /** The end of a Commander deck's name: set code and year. */
    private static final Pattern SET_AND_YEAR = Pattern.compile("\\[(\\w+)] \\[(\\d{4})]$");

    private static List<Entry> cached;

    private PreconDecks() {}

    /** Reads the decks in a background thread, so that a later {@link #all()} answers at once. */
    public static void warmUp() {
        Thread t = new Thread(PreconDecks::all, "precon-decks");
        // A daemon thread does not keep the JVM alive when everything else has stopped.
        t.setDaemon(true);
        t.start();
    }

    /** All decks, sorted by name. The first call reads them (waits for a running warm-up instead). */
    public static synchronized List<Entry> all() {
        if (cached == null) {
            long t0 = System.currentTimeMillis();
            cached = List.copyOf(load());
            System.out.printf(
                    "Preconstructed decks: %d read in %d ms%n", cached.size(), System.currentTimeMillis() - t0);
        }
        return cached;
    }

    public static List<ServerMessage.Precon> infos() {
        List<ServerMessage.Precon> infos = new ArrayList<>();
        for (Entry e : all()) {
            infos.add(e.info());
        }
        return infos;
    }

    /** The text list of the deck with this id, or null. */
    public static String text(String id) {
        for (Entry e : all()) {
            if (e.info().id().equals(id)) {
                return e.text();
            }
        }
        return null;
    }

    /** Text lists of the commander precons Forge finds legal in Commander (phase 039): the AI's default there. */
    public static List<String> commanderTexts() {
        List<String> texts = new ArrayList<>();
        for (Entry e : all()) {
            if (e.info().formats().contains(DeckFormats.COMMANDER)) {
                texts.add(e.text());
            }
        }
        return texts;
    }

    private static List<Entry> load() {
        List<Entry> entries = new ArrayList<>();
        // Forge's deck manager reads these as plain decks (FModel.getDecks().getCommanderPrecons()), which drops the
        // set from the file's metadata; Forge's precon reader keeps it, and reads the cards the same way.
        IStorage<PreconDeck> commander = new StorageBase<>(
                "Commander precons", new PreconDeck.Reader(new File(ForgeConstants.COMMANDER_PRECON_DIR)));
        Set<String> commanderNames = new HashSet<>();
        Set<String> commanderLists = new HashSet<>();
        for (PreconDeck p : commander) {
            add(entries, "commander", p);
            commanderLists.add(toText(p.getDeck()));
            commanderNames.add(
                    SET_AND_YEAR.matcher(p.getDeck().getName()).replaceFirst("").strip());
        }
        for (PreconDeck p : QuestController.getPrecons()) {
            // Forge has 60 Commander decks in both folders: once in the list is enough. Compared by the cards too, as
            // the name may differ ("Reap the Tide" and "Reap the Tides").
            Deck deck = p.getDeck();
            boolean known = commanderNames.contains(deck.getName()) || commanderLists.contains(toText(deck));
            if (!known || !GameModes.hasCommander(deck)) {
                add(entries, "quest", p);
            }
        }
        for (ExtraPrecons.Extra extra : ExtraPrecons.decks()) {
            addExtra(entries, extra);
        }
        entries.sort(Comparator.comparing((Entry e) -> e.info().name(), String.CASE_INSENSITIVE_ORDER)
                .thenComparing(e -> e.info().id()));
        return entries;
    }

    private static void add(List<Entry> entries, String source, PreconDeck precon) {
        Deck deck = precon.getDeck();
        // getEdition() is "n/a" when the file names no set Forge knows.
        CardEdition edition = StaticData.instance().getEditions().get(precon.getEdition());
        ExtraPrecons.Info about = ExtraPrecons.aboutForgeDeck(deck.getName());
        // Forge names its Commander decks "Elven Empire [KHC] [2021]"; for many of them that is all it says.
        Matcher named = SET_AND_YEAR.matcher(deck.getName());
        boolean hasSuffix = named.find();
        if (edition == null && hasSuffix) {
            edition = StaticData.instance().getEditions().get(named.group(1));
        }
        String description = precon.getDescription();
        List<String> unsupported = unsupportedCards(deck);
        if (!unsupported.isEmpty()) {
            System.out.printf(
                    "Preconstructed deck '%s' left out: Forge does not know %s%n",
                    deck.getName(), String.join(", ", unsupported));
            return;
        }
        String text = toText(deck);
        Integer year = hasSuffix ? Integer.valueOf(named.group(2)) : about.year();
        if (year == null && edition != null && edition.getDate() != null) {
            Calendar c = Calendar.getInstance();
            c.setTime(edition.getDate());
            year = c.get(Calendar.YEAR);
        }
        ServerMessage.Precon info = new ServerMessage.Precon(
                source + ":" + deck.getName(),
                deck.getName(),
                source,
                GameModes.hasCommander(deck) ? "commander" : about.kind(),
                edition == null ? about.set() : edition.getCode(),
                edition == null ? about.setName() : edition.getName(),
                year,
                CardColors.letters(new DeckProxy(deck, "Precon", GameType.Constructed, null).getColor()),
                DeckCheck.legalFormats(text),
                description == null || description.isBlank() ? null : description.strip(),
                countMain(deck),
                GameModes.hasCommander(deck),
                commanders(deck));
        entries.add(new Entry(info, text));
    }

    /** A deck Forge does not ship (phase 084): colours and formats still come from Forge. */
    private static void addExtra(List<Entry> entries, ExtraPrecons.Extra extra) {
        String text;
        Deck deck;
        try {
            // The same way as a deck from a link: Forge's own card names, then a deck that knows them all.
            text = DeckLink.toList(String.join("\n", extra.deck()));
            deck = ForgeDecks.fromText(extra.name(), text);
        } catch (IOException | IllegalArgumentException e) {
            System.out.printf("Preconstructed deck '%s' left out: %s%n", extra.name(), e.getMessage());
            return;
        }
        ServerMessage.Precon info = new ServerMessage.Precon(
                "extra:" + extra.set() + " " + extra.name(),
                extra.name(),
                "extra",
                extra.kind(),
                extra.set(),
                extra.setName(),
                extra.year(),
                CardColors.letters(new DeckProxy(deck, "Precon", GameType.Constructed, null).getColor()),
                DeckCheck.legalFormats(text),
                null,
                countMain(deck),
                GameModes.hasCommander(deck),
                commanders(deck));
        entries.add(new Entry(info, text));
    }

    /** Cards Forge could not find when it read the deck file: it keeps them as "unsupported" placeholders. */
    static List<String> unsupportedCards(Deck deck) {
        List<String> names = new ArrayList<>();
        for (Map.Entry<DeckSection, CardPool> section : deck) {
            for (Map.Entry<PaperCard, Integer> card : section.getValue()) {
                if (card.getKey().getRules() != null
                        && card.getKey().getRules().isUnsupported()
                        && !names.contains(card.getKey().getName())) {
                    names.add(card.getKey().getName());
                }
            }
        }
        return names;
    }

    /**
     * The deck as a text list in DeckText's format: main deck, sideboard, and the commander in its own section
     * (phase 039; before, it was part of the main deck); other sections (planes, schemes, …) are left out.
     */
    static String toText(Deck deck) {
        Map<String, Integer> main = new LinkedHashMap<>();
        addCounts(main, deck.getMain());
        Map<String, Integer> side = new LinkedHashMap<>();
        addCounts(side, deck.get(DeckSection.Sideboard));
        StringBuilder sb = new StringBuilder();
        main.forEach((name, n) -> sb.append(n).append(' ').append(name).append('\n'));
        if (!side.isEmpty()) {
            sb.append("Sideboard\n");
            side.forEach((name, n) -> sb.append(n).append(' ').append(name).append('\n'));
        }
        Map<String, Integer> commander = new LinkedHashMap<>();
        addCounts(commander, deck.get(DeckSection.Commander));
        if (!commander.isEmpty()) {
            sb.append("Commander\n");
            commander.forEach((name, n) -> sb.append(n).append(' ').append(name).append('\n'));
        }
        return sb.toString();
    }

    /** Names of the cards in the deck's Commander section, as in its text list; empty without one. */
    private static List<String> commanders(Deck deck) {
        Map<String, Integer> names = new LinkedHashMap<>();
        addCounts(names, deck.get(DeckSection.Commander));
        return List.copyOf(names.keySet());
    }

    /** Forge keeps one entry per printing: add up the copies of each name. */
    private static void addCounts(Map<String, Integer> counts, CardPool pool) {
        if (pool == null) {
            return;
        }
        for (Map.Entry<PaperCard, Integer> card : pool) {
            counts.merge(card.getKey().getName(), card.getValue(), Integer::sum);
        }
    }

    private static int countMain(Deck deck) {
        CardPool commander = deck.get(DeckSection.Commander);
        return deck.getMain().countAll() + (commander == null ? 0 : commander.countAll());
    }
}
