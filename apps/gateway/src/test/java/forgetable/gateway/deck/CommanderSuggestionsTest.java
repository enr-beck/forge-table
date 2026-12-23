package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftCard;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Card suggestions for a commander from Forge's data (phase 079), as the deck editor's search shows them. */
class CommanderSuggestionsTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static List<String> search(String query, String format, List<String> commanders, List<String> inDeck) {
        CommanderSuggestions.Suggestions s = CommanderSuggestions.forDeck(commanders, inDeck, format);
        return CardSearch.search(query, "", format, s, 0, 1000, null, false).cards().stream()
                .map(DraftCard::name)
                .toList();
    }

    @Test
    void theMostPlayedCardsComeFirstWithoutBasicLands() {
        List<String> names = search("", "Commander", List.of("Krenko, Mob Boss"), List.of());
        assertTrue(names.size() > 100, "cards: " + names.size());
        assertTrue(names.subList(0, 20).contains("Goblin Warchief"), names.toString());
        assertTrue(names.indexOf("Goblin Warchief") < names.indexOf("Goblin Lackey"), names.toString());
        assertFalse(names.contains("Mountain"));
        assertFalse(names.contains("Krenko, Mob Boss"));
    }

    @Test
    void searchTextNarrowsThemAndCardsOfTheDeckAreLeftOut() {
        List<String> names =
                search("t:instant", "Commander", List.of("Krenko, Mob Boss"), List.of("Chaos Warp", "No Such Card"));
        assertTrue(names.contains("Abrade"), names.toString());
        assertFalse(names.contains("Chaos Warp"), names.toString());
        assertFalse(names.contains("Goblin Warchief"), names.toString());
    }

    /** Tymna's data holds cards for all her partners; Forge's colour identity rule keeps those of this pair. */
    @Test
    void partnersCountTogetherInTheirColours() {
        List<String> partners = List.of("Tymna the Weaver", "Thrasios, Triton Hero");
        assertEquals(
                partners,
                CommanderSuggestions.forDeck(partners, List.of(), "Commander").commanders());
        List<String> names = search("", "Commander", partners, List.of());
        assertTrue(names.contains("Mystic Remora"), names.toString());
        assertFalse(names.contains("Underworld Breach"), names.toString());
    }

    /** Forge has data for about a quarter of all commanders; the others get what is played in their colours. */
    @Test
    void aCommanderWithoutDataGetsCardsOfItsColours() {
        CommanderSuggestions.Suggestions s =
                CommanderSuggestions.forDeck(List.of("Jedit Ojanen"), List.of(), "Commander");
        assertEquals(List.of(), s.commanders());
        assertEquals(List.of("Jedit Ojanen"), s.withoutData());
        List<String> names = search("", "Commander", List.of("Jedit Ojanen"), List.of());
        assertTrue(names.subList(0, 30).contains("Swords to Plowshares"), names.toString());
        assertTrue(names.contains("Counterspell"), names.toString());
        assertFalse(names.contains("Lightning Bolt"), names.toString());
    }

    @Test
    void oathbreakerHasItsOwnDataAndTheFormatStillDecides() {
        List<String> oathbreaker = search("", "Oathbreaker", List.of("Chandra, Torch of Defiance"), List.of());
        assertTrue(oathbreaker.contains("Lightning Bolt"), oathbreaker.toString());
        // Tiny Leaders uses Commander's data but allows no card above mana value 3 and not Skullclamp.
        List<String> tiny = search("", "Tiny Leaders", List.of("Krenko, Tin Street Kingpin"), List.of());
        assertTrue(tiny.contains("Goblin Bombardment"), tiny.toString());
        assertFalse(tiny.contains("Skullclamp"), tiny.toString());
        assertFalse(tiny.contains("Siege-Gang Commander"), tiny.toString());
    }

    @Test
    void withoutAKnownCommanderNothingIsSuggested() {
        assertEquals(List.of(), search("", "Commander", List.of("No Such Commander"), List.of()));
        assertEquals(List.of(), search("", null, List.of(), List.of("Sol Ring")));
    }
}
