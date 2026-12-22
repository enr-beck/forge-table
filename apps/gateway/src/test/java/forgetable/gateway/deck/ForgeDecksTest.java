package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import forge.deck.Deck;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Card names from a text list, as Forge knows them. */
class ForgeDecksTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void findsTheHalvesOfARoomCardWrittenWithOneSlashAndNoSpaces() {
        assertEquals("Roaring Furnace // Steaming Sauna", ForgeDecks.knownName("Roaring Furnace/Steaming Sauna"));
        assertEquals("Fire // Ice", ForgeDecks.knownName("Fire /Ice"));
        assertEquals("Fire // Ice", ForgeDecks.knownName("Fire // Ice"));
    }

    @Test
    void keepsRealNamesWithASlashAndKnowsNoMadeUpOnes() {
        assertEquals("Summon: Choco/Mog", ForgeDecks.knownName("Summon: Choco/Mog"));
        assertEquals("SP//dr, Piloted by Peni", ForgeDecks.knownName("SP//dr, Piloted by Peni"));
        assertNull(ForgeDecks.knownName("Lightning/Bolt"));
    }

    @Test
    void buildsTheDeckUnderForgesName() {
        Deck deck = ForgeDecks.fromText("rooms", "2 Roaring Furnace/Steaming Sauna\n58 Mountain");
        assertEquals(2, deck.getMain().countByName("Roaring Furnace // Steaming Sauna"));
    }
}
