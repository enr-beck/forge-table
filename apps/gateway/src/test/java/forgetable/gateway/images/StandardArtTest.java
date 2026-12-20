package forgetable.gateway.images;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.ImageKeys;
import forge.StaticData;
import forge.card.CardDb;
import forge.card.CardEdition;
import forge.item.PaperCard;
import forge.util.ImageUtil;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** The "Standard card art" mapping against Forge's real card database. */
class StandardArtTest {

    @BeforeAll
    static void initForge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static boolean regularSet(PaperCard card) {
        CardEdition edition = StaticData.instance().getEditions().get(card.getEdition());
        return CardDb.CardArtPreference.LATEST_ART_CORE_EXPANSIONS_REPRINT_ONLY.acceptsSetType(edition);
    }

    /** A printing of the card from a promo, Secret Lair or other special product (the examples in the request). */
    private static PaperCard specialPrinting(String name) {
        return StaticData.instance().getCommonCards().getAllCards(name).stream()
                .filter(c -> !regularSet(c))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Forge knows no special printing of " + name));
    }

    @Test
    void specialPrintingsBecomeARegularOne() {
        for (String name : new String[] {"Llanowar Elves", "Get Lost"}) {
            String special = specialPrinting(name).getImageKey(false);
            String standard = StandardArt.keyFor(special);
            assertNotEquals(special, standard, name);
            PaperCard card = ImageUtil.getPaperCardFromImageKey(standard);
            assertNotNull(card, standard);
            assertEquals(name, card.getName());
            assertTrue(regularSet(card), standard);
            assertTrue(StaticData.instance().getCommonCards().isTraditionalFramePrint(card), standard);
        }
    }

    @Test
    void aRegularPrintingIsFoundWhenTheNewestSetsFirstArtIsSpecial() {
        // Forge 2.0.16: the newest regular set of Opt has a special version as its first art, so until phase 041
        // Opt kept the art of Tarkir Dragonstorm Commander.
        for (String name : new String[] {"Opt", "Spell Pierce", "Stock Up"}) {
            String special = specialPrinting(name).getImageKey(false);
            PaperCard card = ImageUtil.getPaperCardFromImageKey(StandardArt.keyFor(special));
            assertNotNull(card, name);
            assertTrue(regularSet(card), card.toString());
            assertTrue(StaticData.instance().getCommonCards().isTraditionalFramePrint(card), card.toString());
        }
    }

    @Test
    void theFaceSuffixIsKept() {
        String special = specialPrinting("Llanowar Elves").getImageKey(false);
        String standard = StandardArt.keyFor(special + ImageKeys.BACKFACE_POSTFIX);
        assertTrue(standard.endsWith(ImageKeys.BACKFACE_POSTFIX), standard);
        assertEquals(StandardArt.keyFor(special) + ImageKeys.BACKFACE_POSTFIX, standard);
    }

    @Test
    void regularPrintingsTokensAndUnknownKeysStayAsTheyAre() {
        PaperCard regular = StaticData.instance().getCommonCards().getAllCards("Llanowar Elves").stream()
                .filter(c ->
                        regularSet(c) && StaticData.instance().getCommonCards().isTraditionalFramePrint(c))
                .findFirst()
                .orElseThrow();
        String elves = regular.getImageKey(false);
        assertEquals(elves, StandardArt.keyFor(elves));
        for (PaperCard forest : StaticData.instance().getCommonCards().getAllCards("Forest")) {
            String key = forest.getImageKey(false);
            assertEquals(key, StandardArt.keyFor(key), "basic lands keep their art");
        }
        assertEquals("t:hidden", StandardArt.keyFor("t:hidden"));
        assertEquals("c:No Such Card|XXX|1", StandardArt.keyFor("c:No Such Card|XXX|1"));
        assertEquals(null, StandardArt.keyFor(null));
    }
}
