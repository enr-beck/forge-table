package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.deck.Deck;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.ServerMessage;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Forge's preconstructed decks (phase 033): the list, its metadata from Forge, and the text lists. */
class PreconDecksTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static ServerMessage.Precon find(String id) {
        return PreconDecks.infos().stream()
                .filter(p -> p.id().equals(id))
                .findFirst()
                .orElseThrow(() -> new AssertionError("no precon " + id));
    }

    @Test
    void listHasTheQuestAndTheCommanderDecksWithUniqueIdsSortedByName() {
        List<ServerMessage.Precon> all = PreconDecks.infos();
        long quest = all.stream().filter(p -> p.source().equals("quest")).count();
        long commander =
                all.stream().filter(p -> p.source().equals("commander")).count();
        // Forge 2.0.16 ships 505 (60 of them among the Commander decks too) and 184; a later Forge may add some, and
        // leaves out none we know of.
        assertTrue(quest >= 440, "quest precons: " + quest);
        assertTrue(commander >= 180, "commander precons: " + commander);
        Set<String> ids = new HashSet<>();
        for (ServerMessage.Precon p : all) {
            assertTrue(ids.add(p.id()), "duplicate id " + p.id());
            String name = p.source().equals("extra") ? p.set() + " " + p.name() : p.name();
            assertEquals(p.source() + ":" + name, p.id());
        }
        for (int i = 1; i < all.size(); i++) {
            assertTrue(
                    String.CASE_INSENSITIVE_ORDER.compare(
                                    all.get(i - 1).name(), all.get(i).name())
                            <= 0,
                    all.get(i - 1).name() + " before " + all.get(i).name());
        }
    }

    @Test
    void aQuestPreconCarriesForgesSetYearColoursFormatsAndDescription() {
        ServerMessage.Precon grave = find("quest:Grave Power");
        assertEquals("DKA", grave.set());
        assertEquals("Dark Ascension", grave.setName());
        assertEquals(2012, grave.year());
        assertEquals("UG", grave.colors());
        assertEquals(60, grave.cards());
        assertTrue(grave.description().startsWith("No need to fear death"), grave.description());
        // Formats are Forge's verdict, the same as for a saved deck with this text.
        assertEquals(DeckCheck.legalFormats(PreconDecks.text(grave.id())), grave.formats());
        assertTrue(grave.formats().contains("Modern"), grave.formats().toString());
        assertTrue(!grave.formats().contains("Standard"), grave.formats().toString());
    }

    @Test
    void aCommanderPreconKeepsItsCommanderInTheCommanderSection() {
        ServerMessage.Precon elves = find("commander:Elven Empire [KHC] [2021]");
        assertEquals(100, elves.cards());
        assertEquals(List.of("Lathril, Blade of the Elves"), elves.commanders());
        assertEquals("KHC", elves.set());
        assertNull(elves.description());
        // Phase 039: played only as a Commander deck.
        assertEquals(List.of("Commander"), elves.formats());
        String text = PreconDecks.text(elves.id());
        assertTrue(text.endsWith("Commander\n1 Lathril, Blade of the Elves\n"), text);
        Deck deck = ForgeDecks.fromText("elves", text);
        assertEquals(99, deck.getMain().countAll());
        assertEquals("Lathril, Blade of the Elves", deck.getCommanders().get(0).getName());
        assertTrue(PreconDecks.commanderTexts().contains(text));
    }

    @Test
    void mostCommanderDecksAreLegalInCommanderAndNoneInAConstructedFormat() {
        long legal = 0;
        for (ServerMessage.Precon p : PreconDecks.infos()) {
            // A few quest precons are Commander decks too (Forge keeps some commander products there).
            assertTrue(!p.source().equals("commander") || p.commander(), p.id());
            assertEquals(p.commander(), !p.commanders().isEmpty(), p.id());
            if (p.commander()) {
                assertTrue(
                        p.formats().isEmpty() || p.formats().equals(List.of("Commander")), p.id() + " " + p.formats());
                legal += p.formats().isEmpty() ? 0 : 1;
            } else {
                assertFalse(p.formats().contains("Commander"), p.id());
            }
        }
        assertTrue(legal > 150, "commander precons legal in Commander: " + legal);
    }

    @Test
    void everyTextListReadsBackWithTheSameNumberOfCards() {
        for (ServerMessage.Precon p : PreconDecks.infos()) {
            String text = PreconDecks.text(p.id());
            assertNotNull(text, p.id());
            // fromText throws on a card name Forge does not know.
            Deck deck = ForgeDecks.fromText(p.name(), text);
            assertEquals(p.cards(), GameModes.cardCount(deck), p.id());
        }
    }

    @Test
    void everyDeckForgeDoesNotShipIsLoadedWithForgesColoursAndFormats() {
        long extra = PreconDecks.infos().stream()
                .filter(p -> p.source().equals("extra"))
                .count();
        // A deck with a card Forge does not know would be left out.
        assertEquals(ExtraPrecons.decks().size(), extra);
        ServerMessage.Precon mind = find("extra:DDS Mind");
        assertEquals("duel", mind.kind());
        assertEquals("Duel Decks: Mind vs. Might", mind.setName());
        assertEquals(2017, mind.year());
        assertEquals("UR", mind.colors());
        assertEquals(60, mind.cards());
        assertTrue(mind.formats().contains("Legacy"), mind.formats().toString());
        ServerMessage.Precon commander = find("extra:SLD 20 Ways to Win");
        assertEquals(100, commander.cards());
        assertTrue(commander.commander());
        assertEquals(List.of("Commander"), commander.formats());
    }

    /** Fails when a new Forge brings decks we have not sorted yet: run scripts/import-precons.mjs again. */
    @Test
    void everyDeckHasAKind() {
        Set<String> kinds =
                Set.of("commander", "duel", "tournament", "challenger", "theme", "intro", "starter", "other");
        for (ServerMessage.Precon p : PreconDecks.infos()) {
            assertTrue(kinds.contains(p.kind()), p.id() + " " + p.kind());
            assertEquals(p.commander(), p.kind().equals("commander"), p.id());
        }
    }

    @Test
    void aCommanderDeckInBothOfForgesFoldersIsListedOnceWithItsYear() {
        List<ServerMessage.Precon> elves = PreconDecks.infos().stream()
                .filter(p -> p.name().startsWith("Elven Empire"))
                .toList();
        assertEquals(1, elves.size());
        assertEquals(2021, elves.get(0).year());
        // Forge names this one differently in its two folders.
        assertEquals(
                List.of("Reap the Tides [CMR] [2020]"),
                PreconDecks.infos().stream()
                        .map(ServerMessage.Precon::name)
                        .filter(name -> name.startsWith("Reap the Tide"))
                        .toList());
        for (ServerMessage.Precon p : PreconDecks.infos()) {
            assertNotNull(p.year(), p.id());
        }
    }

    @Test
    void unknownIdHasNoText() {
        assertNull(PreconDecks.text("quest:No Such Deck"));
        assertTrue(PreconDecks.unsupportedCards(new Deck("empty")).isEmpty());
    }
}
