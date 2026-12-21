package forgetable.gateway.draft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.card.CardEdition;
import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftPick;
import forgetable.gateway.protocol.DraftReplay;
import forgetable.gateway.protocol.DraftReplaySeatPack;
import forgetable.gateway.protocol.DraftReplayStep;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Replay of a pick log for the browser (phase 015): packs per step, picked positions, differences. No network. */
class DraftReplayerTest {

    private static CardEdition set;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        set = DraftSets.find(Config.draftDefaultSet());
    }

    /** A finished 4-seat draft, seats 0 and 2 human with picks from a fixed generator. */
    private static DraftEngine play() {
        List<DraftLogSeat> seats = List.of(
                new DraftLogSeat(0, "human", "Alex"),
                new DraftLogSeat(1, "ai", "AI 2"),
                new DraftLogSeat(2, "human", "Sam"),
                new DraftLogSeat(3, "ai", "AI 4"));
        DraftEngine e = new DraftEngine(set, 0x5EEDL, seats);
        Random choices = new Random(7);
        while (!e.isFinished()) {
            int step = e.step();
            for (int seat : new int[] {0, 2}) {
                if (!e.isFinished() && e.step() == step && !e.hasPicked(seat)) {
                    e.pick(seat, step, choices.nextInt(e.pack(seat).size()));
                }
            }
        }
        return e;
    }

    @Test
    void everyPackAndPickOfTheDraftIsShown() {
        DraftEngine played = play();
        DraftLog log = played.log();
        DraftReplay r = DraftReplayer.replay(DraftSetList.of(set), log, null);

        assertNull(r.firstDifference());
        assertEquals(log.picks(), r.picks());
        assertEquals(set.getCode(), r.setCode());
        assertEquals(log.picks().get(log.picks().size() - 1).step(), r.steps().size());

        List<List<String>> pools = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            pools.add(new ArrayList<>());
        }
        int stepNo = 0;
        for (DraftReplayStep step : r.steps()) {
            assertEquals(++stepNo, step.step());
            assertEquals(4, step.packs().size());
            for (DraftReplaySeatPack pack : step.packs()) {
                List<String> expected = log.picks().stream()
                        .filter(p -> p.step() == step.step() && p.seat() == pack.seat())
                        .map(DraftPick::card)
                        .toList();
                List<String> shown = pack.picked().stream()
                        .map(pos -> r.cards().get(pack.cards().get(pos)).name())
                        .toList();
                assertEquals(expected, shown, "step " + step.step() + " seat " + pack.seat());
                pools.get(pack.seat()).addAll(shown);
            }
        }
        DraftReplayStep first = r.steps().get(0);
        assertEquals(1, first.round());
        assertEquals(1, first.pick());
        assertTrue(first.packs().get(0).cards().size() >= 14, "a full first pack");
        for (int seat = 0; seat < 4; seat++) {
            assertEquals(played.pool(seat).stream().map(PaperCard::getName).toList(), pools.get(seat), "pool " + seat);
        }
    }

    @Test
    void aLogThatForgeDoesNotReproduceNamesTheFirstDifference() {
        DraftLog log = play().log();
        List<DraftPick> picks = new ArrayList<>(log.picks());
        int ai = 1; // step 1, seat 1 is an AI pick: Forge makes it again, so the changed name shows up
        DraftPick p = picks.get(ai);
        assertEquals(1, p.seat());
        picks.set(ai, new DraftPick(p.step(), p.seat(), p.index(), "Not " + p.card(), p.auto()));
        DraftReplay r = DraftReplayer.replay(
                DraftSetList.of(set), new DraftLog(log.format(), log.setCode(), log.seed(), log.seats(), picks), null);
        assertEquals(ai, r.firstDifference());
    }

    @Test
    void extraPicksInOneStepAreMappedToTheStartingPack() {
        List<DraftPick> picks = List.of(
                new DraftPick(3, 0, 2, "c", false),
                new DraftPick(3, 0, 2, "d", false),
                new DraftPick(3, 1, 0, "x", false),
                new DraftPick(4, 0, 0, "y", false));
        assertEquals(List.of(2, 3), DraftReplayer.pickedPositions(picks, 3, 0, 5));
        assertEquals(List.of(), DraftReplayer.pickedPositions(picks, 3, 2, 5));
    }

    @Test
    void brokenLogsAreRefusedBeforeForgeSeesThem() {
        List<DraftLogSeat> two = List.of(new DraftLogSeat(0, "human", "A"), new DraftLogSeat(1, "ai", "B"));
        assertNull(DraftReplayer.problem(new DraftLog(1, "FDN", "2A", two, List.of())));
        assertNotNull(DraftReplayer.problem(new DraftLog(2, "FDN", "2A", two, List.of())));
        assertNotNull(DraftReplayer.problem(new DraftLog(1, "FDN", "xyz", two, List.of())));
        assertNotNull(DraftReplayer.problem(new DraftLog(1, "FDN", "2A", two.subList(0, 1), List.of())));
        assertNotNull(DraftReplayer.problem(new DraftLog(1, "FDN", "2A", List.of(two.get(1), two.get(0)), List.of())));
        assertNotNull(
                DraftReplayer.problem(new DraftLog(1, "FDN", "2A", two, List.of(new DraftPick(1, 2, 0, "x", false)))));
        assertNotNull(DraftReplayer.problem(new DraftLog(1, null, "2A", two, List.of())));
    }
}
