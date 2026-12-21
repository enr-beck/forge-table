package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.keyword.Keyword;
import forge.game.keyword.KeywordCollectionView;
import forge.game.keyword.KeywordView;
import forgetable.gateway.Config;
import forgetable.gateway.protocol.KeywordState;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Phase 025: the keywords the client gets are Forge's titles and reminder texts, without internal ones. */
class KeywordsTest {

    @BeforeAll
    static void initForge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static KeywordView view(String keyword) {
        return Keyword.getInstance(keyword).getView();
    }

    @Test
    void keywordsAreSentWithForgesTitleAndReminderText() {
        KeywordCollectionView keywords = new KeywordCollectionView(
                List.of(view("Flying"), view("First Strike"), view("Ward:2"), view("Flying")));

        List<KeywordState> out = ViewProjector.keywords(keywords);

        assertEquals(
                List.of("Flying", "First Strike", "Ward {2}"),
                out.stream().map(KeywordState::title).toList());
        assertEquals(
                "This creature can't be blocked except by creatures with flying or reach.",
                out.get(0).reminder());
        assertTrue(
                out.get(2).reminder().contains("{2}"),
                "amount filled in: " + out.get(2).reminder());
    }

    @Test
    void internalKeywordsWithoutATitleAreLeftOut() {
        KeywordCollectionView keywords =
                new KeywordCollectionView(List.of(view("CARDNAME can't attack or block alone."), view("Haste")));

        assertEquals(
                List.of("Haste"),
                ViewProjector.keywords(keywords).stream()
                        .map(KeywordState::title)
                        .toList());
    }

    /**
     * Forge titles "Protection from red" (how card scripts and ProtectEffect write it) as "Protection from from red";
     * the client gets the word once, in the title and in the explanation, and the other spellings stay as they were.
     */
    @Test
    void protectionFromAColourNamesTheColourOnce() {
        List<KeywordState> out = ViewProjector.keywords(new KeywordCollectionView(List.of(
                view("Protection from red"),
                view("Protection:Card.Dragon:Dragons"),
                view("Protection from everything"),
                view("Hexproof from black"))));

        assertEquals(
                List.of(
                        "Protection from red",
                        "Protection from Dragons",
                        "Protection from everything",
                        "Hexproof from black"),
                out.stream().map(KeywordState::title).toList());
        assertTrue(
                out.get(0).reminder().endsWith("enchanted by red."), out.get(0).reminder());
        assertTrue(
                out.get(1).reminder().endsWith("enchanted by Dragons."),
                out.get(1).reminder());
        assertTrue(
                out.get(2).reminder().endsWith("enchanted by everything."),
                out.get(2).reminder());
        assertTrue(
                out.get(3).reminder().contains("target of black spells"),
                out.get(3).reminder());
        assertTrue(out.stream().noneMatch(k -> (k.title() + k.reminder()).contains("from from")));
    }

    /**
     * Watches for Forge's fix: fails once Forge's own title no longer doubles the word. Then remove
     * ViewProjector.doubledFrom, its call in ViewProjector.keywords, and this test.
     */
    @Test
    void forgeStillDoublesTheFromInItsOwnTitle() {
        assertEquals(
                "Protection from from red",
                view("Protection from red").title(),
                "Forge fixed the doubled 'from': remove ViewProjector.doubledFrom and this test");
    }

    @Test
    void noKeywords() {
        assertEquals(List.of(), ViewProjector.keywords(null));
        assertEquals(List.of(), ViewProjector.keywords(KeywordCollectionView.EMPTY));
    }
}
