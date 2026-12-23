package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DeckAnalysis;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Deck analysis, Commander bracket and the extra formats (phase 075): Forge's own numbers and verdicts. */
class DeckAnalyserTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void countsCurveSymbolsAndSources() {
        DeckAnalysis a = DeckCheck.legality(
                        "4 Lightning Bolt\n4 Hill Giant\n2 Grizzly Bears\n10 Mountain\n2 Stomping Ground")
                .analysis();
        assertEquals(22, a.cards());
        assertEquals(12, a.lands());
        assertEquals(9, a.curve().size());
        assertEquals(new DeckAnalysis.CurveStep(0, 4), a.curve().get(1));
        assertEquals(new DeckAnalysis.CurveStep(4, 0), a.curve().get(4));
        assertEquals(2.4, a.averageManaValue());
        assertEquals(8, a.manaSymbols().get("R"));
        assertEquals(2, a.manaSymbols().get("G"));
        assertEquals(12, a.landSources().get("R"));
        assertEquals(2, a.landSources().get("G"));
        assertEquals(List.of(), a.uncastable());
    }

    @Test
    void namesCardsTheDeckCannotPayFor() {
        assertEquals(
                List.of("Grizzly Bears"),
                DeckCheck.legality("4 Lightning Bolt\n2 Grizzly Bears\n20 Mountain")
                        .analysis()
                        .uncastable());
        // An unknown card does not stop the numbers for the others, an unreadable list does.
        assertEquals(
                20,
                DeckCheck.legality("1 Lightnig Bolt\n20 Mountain").analysis().lands());
        assertNull(DeckCheck.legality("0 Mountain").analysis());
    }

    @Test
    void onlyDecksWithACommanderHaveABracket() {
        assertNull(DeckCheck.legality("60 Mountain").bracket());
        String krenko = "Commander\n1 Krenko, Mob Boss\nMain\n";
        assertEquals(1, DeckCheck.legality(krenko + "99 Mountain").bracket().bracket());
        // One of the Game Changers of the official list raises the bracket, and Forge says which.
        var strong = DeckCheck.legality(krenko + "98 Mountain\n1 Gamble").bracket();
        assertEquals(3, strong.bracket());
        assertTrue(strong.explanation().contains("Gamble"), strong.explanation());
    }

    @Test
    void casualFormatsAreCheckedAndSearched() {
        assertTrue(DeckFormats.names().containsAll(List.of("Premodern", "Canadian Highlander", "PreDH")));
        String bolts = "4 Lightning Bolt\n56 Mountain";
        assertTrue(DeckCheck.legality(bolts).formats().contains("Premodern"));
        assertFalse(DeckCheck.legality("4 Ragavan, Nimble Pilferer\n56 Mountain")
                .formats()
                .contains("Premodern"));
        // Canadian Highlander: 100 different cards.
        assertFalse(DeckCheck.legality(bolts).formats().contains("Canadian Highlander"));
        assertNotNull(DeckFormats.find("Canadian Highlander"));

        // PreDH: Commander's rules with the sets up to 2011.
        String old = "Commander\n1 Krenko, Mob Boss\nMain\n99 Mountain";
        assertFalse(DeckCheck.legality(old).formats().contains("PreDH"), "Krenko is from 2012");
        String kiki = "Commander\n1 Kiki-Jiki, Mirror Breaker\nMain\n";
        assertTrue(DeckCheck.legality(kiki + "99 Mountain").formats().contains("PreDH"));
        assertTrue(DeckCheck.check(1, kiki + "99 Mountain", "PreDH").legal());
        assertFalse(DeckCheck.check(1, kiki + "98 Mountain\n1 Ragavan, Nimble Pilferer", "PreDH")
                .legal());

        assertEquals(
                1,
                CardSearch.search("Krenko, Mob Boss", "", "Commander", 0, 5, null, false)
                        .cards()
                        .size());
        assertEquals(
                0,
                CardSearch.search("Krenko, Mob Boss", "", "PreDH", 0, 5, null, false)
                        .cards()
                        .size());
        assertEquals(
                0,
                CardSearch.search("Ragavan", "", "Premodern", 0, 5, null, false)
                        .cards()
                        .size());
    }
}
