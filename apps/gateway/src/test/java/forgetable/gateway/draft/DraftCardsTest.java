package forgetable.gateway.draft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.StaticData;
import forge.card.CardEdition;
import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftCard;
import forgetable.gateway.protocol.DraftLogSeat;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Card ratings (phase 058): Forge's raw pick score per card in its set, null for basic lands. No network. */
class DraftCardsTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static PaperCard card(String name, String set) {
        PaperCard card = StaticData.instance().getCommonCards().getCard(name, set);
        assertNotNull(card, name + " from " + set);
        return card;
    }

    @Test
    void firstAndLastOfASetsPickList() {
        // res/draft/rankings/m21.rnk: Baneslayer Angel is #1, Tormod's Crypt #259 (the last).
        Integer first = DraftCards.of(card("Baneslayer Angel", "M21"), null).rating();
        Integer last = DraftCards.of(card("Tormod's Crypt", "M21"), null).rating();
        assertEquals(100, first);
        assertNotNull(last);
        assertTrue(last <= 1, "last pick scores about 0, got " + last);
    }

    @Test
    void frameColoursAsAtTheTable() {
        // Draft and search cards: the same frame as a card in a game (CardFrame), from the printing alone.
        assertEquals("R", DraftCards.of(card("Lightning Bolt", "M11"), null).frameColors());
        assertEquals("M", DraftCards.of(card("Niv-Mizzet, Parun", "GRN"), null).frameColors());
        assertEquals("W", DraftCards.of(card("Plains", "M21"), null).frameColors());
        assertEquals("RU", DraftCards.of(card("Fire // Ice", "APC"), null).frameColors());
    }

    @Test
    void manaValueIsForges() {
        assertEquals(1, DraftCards.of(card("Lightning Bolt", "M11"), null).manaValue());
        assertEquals(6, DraftCards.of(card("Niv-Mizzet, Parun", "GRN"), null).manaValue());
        assertEquals(0, DraftCards.of(card("Plains", "M21"), null).manaValue());
    }

    @Test
    void basicLandHasNoRating() {
        assertNull(DraftCards.of(card("Plains", "M21"), null).rating());
    }

    @Test
    void cardsInARealPackAreRatedFromZeroToHundred() {
        CardEdition set = DraftSets.find(Config.draftDefaultSet());
        List<DraftLogSeat> seats = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            seats.add(new DraftLogSeat(i, i == 0 ? "human" : "ai", "Seat " + i));
        }
        DraftEngine engine = new DraftEngine(set, 1234L, seats);
        int rated = 0;
        for (DraftCard c : DraftCards.of(engine.pack(0), null)) {
            if (c.rating() == null) continue;
            assertTrue(c.rating() >= 0 && c.rating() <= 100, c.name() + ": " + c.rating());
            rated++;
        }
        assertTrue(rated > 0, "a pack of " + set.getCode() + " has rated cards");
    }
}
