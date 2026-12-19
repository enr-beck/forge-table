package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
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

/** Forge's preconstructed decks (phase 032): the list, its metadata from Forge, and the text lists. */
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
        // Forge 2.0.16 ships 505 and 184; a later Forge may add some, and leaves out none we know of.
        assertTrue(quest >= 500, "quest precons: " + quest);
        assertTrue(commander >= 180, "commander precons: " + commander);
        Set<String> ids = new HashSet<>();
        for (ServerMessage.Precon p : all) {
            assertTrue(ids.add(p.id()), "duplicate id " + p.id());
            assertTrue(p.id().equals(p.source() + ":" + p.name()), p.id());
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
    void aCommanderPreconPlaysWithItsCommanderInTheMainDeck() {
        ServerMessage.Precon elves = find("commander:Elven Empire [KHC] [2021]");
        assertEquals(100, elves.cards());
        assertEquals("KHC", elves.set());
        assertNull(elves.description());
        String text = PreconDecks.text(elves.id());
        assertTrue(text.startsWith("1 Lathril, Blade of the Elves\n"), text);
        Deck deck = ForgeDecks.fromText("elves", text);
        assertEquals(100, deck.getMain().countAll());
    }

    @Test
    void everyTextListReadsBackWithTheSameNumberOfCards() {
        for (ServerMessage.Precon p : PreconDecks.infos()) {
            String text = PreconDecks.text(p.id());
            assertNotNull(text, p.id());
            // fromText throws on a card name Forge does not know.
            Deck deck = ForgeDecks.fromText(p.name(), text);
            assertEquals(p.cards(), deck.getMain().countAll(), p.id());
        }
    }

    @Test
    void unknownIdHasNoText() {
        assertNull(PreconDecks.text("quest:No Such Deck"));
        assertTrue(PreconDecks.unsupportedCards(new Deck("empty")).isEmpty());
    }
}
