package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.keyword.Keyword;
import forge.game.keyword.KeywordCollectionView;
import forge.game.keyword.KeywordView;
import forgetable.gateway.protocol.KeywordState;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Phase 025: the keywords the client gets are Forge's titles and reminder texts, without internal ones. */
class KeywordsTest {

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

    @Test
    void noKeywords() {
        assertEquals(List.of(), ViewProjector.keywords(null));
        assertEquals(List.of(), ViewProjector.keywords(KeywordCollectionView.EMPTY));
    }
}
