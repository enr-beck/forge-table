package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftCard;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** German card names from Forge's language file (phase 081): the list itself and the card search with them. */
class GermanNamesTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static List<String> found(String query, boolean germanNames) {
        return CardSearch.search(query, "", null, null, 0, 100_000, null, germanNames).cards().stream()
                .map(DraftCard::name)
                .toList();
    }

    @Test
    void readsOnlyNamesThatDiffer() {
        Map<String, String> names = GermanNames.parse(Stream.of(
                "Shock|Schock|Spontanzauber|Text|with a bar",
                "Megatog|Megatog|Kreatur|Text",
                "No Name||Kreatur|Text",
                "Garbage Elemental $C|Müllelementar|Kreatur|Text",
                "",
                "broken line"));
        assertEquals(Map.of("Shock", "Schock", "Garbage Elemental", "Müllelementar"), names);
    }

    @Test
    void knowsForgesNames() {
        assertEquals("Blitzschlag", GermanNames.all().get("Lightning Bolt"));
        assertEquals("Paradiesvögel", GermanNames.all().get("Birds of Paradise"));
        assertTrue(
                GermanNames.all().size() > 25_000, "names: " + GermanNames.all().size());
    }

    @Test
    void forgeStillHasNoGermanNameForForest() {
        assertFalse(
                GermanNames.readForges().containsKey("Forest"),
                "Forge now has a German name for Forest: remove GermanNames.withForest and its entry in forge.md");
        assertEquals("Wald", GermanNames.all().get("Forest"));
    }

    @Test
    void searchFindsGermanNamesOnlyWhenAsked() {
        assertEquals("Lightning Bolt", found("Blitzschlag", true).get(0));
        assertFalse(found("Blitzschlag", false).contains("Lightning Bolt"));
        // The English name still works, also together with a shortcut.
        assertEquals("Lightning Bolt", found("lightning bolt", true).get(0));
        assertTrue(found("blitzschlag c:r mv=1", true).contains("Lightning Bolt"));
        assertFalse(found("blitzschlag c:u", true).contains("Lightning Bolt"));
    }

    @Test
    void searchFindsTheSecondFaceByItsGermanName() {
        assertTrue(found("Gemeiner Diebstahl", true).contains("Brazen Borrower"));
    }

    @Test
    void sortsByGermanNameWithUmlauts() {
        List<String> found = found("t:elf mv=1 c=g", true);
        List<String> german = found.stream()
                .map(name -> GermanNames.all().getOrDefault(name, name))
                .toList();
        List<String> sorted = german.stream()
                .sorted(java.text.Collator.getInstance(java.util.Locale.GERMAN))
                .toList();
        assertEquals(sorted, german);
    }
}
