package forgetable.gateway.draft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.StaticData;
import forge.card.ColorSet;
import forge.card.MagicColor;
import forge.gamemodes.limited.CardRanker;
import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftLogSeat;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Forge's pick tip (phase 060): Forge's own ranking of a pack, mapped to pack positions. No network. */
class DraftTipsTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private static List<PaperCard> firstPack() {
        List<DraftLogSeat> seats = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            seats.add(new DraftLogSeat(i, i == 0 ? "human" : "ai", "Seat " + i));
        }
        return new DraftEngine(DraftSets.find(Config.draftDefaultSet()), 4321L, seats).pack(0);
    }

    private static PaperCard card(String name, String set) {
        return StaticData.instance().getCommonCards().getCard(name, set);
    }

    @Test
    void firstPickIsForgesOwnFavourite() {
        List<PaperCard> pack = firstPack();
        List<Integer> top = DraftTips.topPicks(pack, List.of(), false);
        assertEquals(3, top.size());
        assertEquals(3, top.stream().distinct().count());
        List<PaperCard> forge = CardRanker.rankCardsInPack(pack, List.of(), ColorSet.fromMask(0), true);
        for (int i = 0; i < 3; i++) {
            assertEquals(forge.get(i), pack.get(top.get(i)), "rank " + (i + 1));
        }
    }

    @Test
    void earlierPicksSetTheColoursLikeForgesAi() {
        // Two green picks: Forge's AI would now be green plus one more colour; ranking with those colours.
        List<PaperCard> pool = List.of(card("Elder Gargaroth", "M21"), card("Llanowar Visionary", "M21"));
        List<PaperCard> pack = firstPack();
        List<Integer> top = DraftTips.topPicks(pack, pool, false);
        List<PaperCard> forge = CardRanker.rankCardsInPack(pack, pool, ColorSet.fromMask(MagicColor.GREEN), true);
        assertEquals(forge.get(0), pack.get(top.get(0)));
        assertTrue(top.stream().allMatch(i -> i >= 0 && i < pack.size()));
    }

    @Test
    void emptyPackHasNoTip() {
        assertTrue(DraftTips.topPicks(List.of(), List.of(), false).isEmpty());
    }
}
