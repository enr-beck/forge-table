package forgetable.gateway.draft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.gamemodes.limited.IBoosterDraft;
import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftCube;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftReplay;
import forgetable.gateway.protocol.ProtocolJson;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Packs from a card list instead of a set: reading the list, dealing, drafting, replay, sealed. No network. */
class CubeTest {

    private static final int MAX = 2000;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    /** 2 copies each of 45 different cards: exactly enough for a draft with 2 seats. */
    private static String list90() {
        StringBuilder text = new StringBuilder("# a small cube\n");
        for (PaperCard c :
                cube("LSVCube").deal(1L, 3).stream().flatMap(List::stream).toList()) {
            text.append("2 ").append(c.getName()).append('\n');
        }
        return text.toString();
    }

    private static Cube cube(String id) {
        Cube cube = ForgeCubes.find(id);
        assertNotNull(cube, id);
        return cube;
    }

    private static List<DraftLogSeat> seats(int n) {
        List<DraftLogSeat> seats = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            seats.add(new DraftLogSeat(i, i == 0 ? "human" : "ai", "Player " + i));
        }
        return seats;
    }

    private static Map<String, Integer> count(List<PaperCard> cards) {
        Map<String, Integer> counts = new HashMap<>();
        cards.forEach(c -> counts.merge(c.getName(), 1, Integer::sum));
        return counts;
    }

    /** The person always takes the first card. */
    private static DraftEngine play(DraftSetList sets, long seed, int seats) {
        DraftEngine e = new DraftEngine(sets, seed, seats(seats));
        while (!e.isFinished()) {
            e.pick(0, e.step(), 0);
        }
        return e;
    }

    @Test
    void offersForgesCubes() {
        List<DraftCube> cubes = ForgeCubes.list();
        assertTrue(cubes.size() > 80, "only " + cubes.size() + " cubes");
        assertTrue(cubes.stream().allMatch(c -> c.draftSeats() >= 2 && c.id().equals(c.name())));
        DraftCube lsv =
                cubes.stream().filter(c -> c.id().equals("LSVCube")).findFirst().orElseThrow();
        assertEquals(Math.min(8, lsv.cards() / 45), lsv.draftSeats());
        assertEquals(Math.min(8, lsv.cards() / 90), lsv.sealedSeats());
        assertNull(ForgeCubes.find("no such cube"));
    }

    @Test
    void readsAnOwnListAndNamesWhatIsWrongWithIt() {
        Cube cube =
                Cube.fromText(" Pauper night ", "3 Lightning Bolt\nCounterspell (7ED) 67\n\nSideboard\n1 Shock", MAX);
        assertEquals(new DraftCube(null, "Pauper night", 4, 0, 0, List.of()), cube.asProtocol());

        String unknown = assertThrows(
                        Cube.CubeException.class, () -> Cube.fromText("x", "Lightning Bolt\nLihgtning Bolt", MAX))
                .getMessage();
        assertTrue(unknown.contains("Lihgtning Bolt"), unknown);
        assertThrows(Cube.CubeException.class, () -> Cube.fromText("x", "", MAX));
        assertThrows(Cube.CubeException.class, () -> Cube.fromText("x", "2001 Lightning Bolt", MAX));
        assertThrows(Cube.CubeException.class, () -> Cube.fromText("x", "99999999999 Lightning Bolt", MAX));
    }

    /** Forge would ask about these cards in windows of its own during the draft, which hangs on a server. */
    @Test
    void leavesOutCardsThatAskDuringTheDraft() {
        DraftCube cube =
                Cube.fromText("x", "Cogwork Librarian\nLightning Bolt", MAX).asProtocol();
        assertEquals(1, cube.cards());
        assertEquals(List.of("Cogwork Librarian"), cube.leftOut());
    }

    @Test
    void dealsEveryCardAtMostAsOftenAsListed() {
        Cube cube = Cube.fromText("Small", list90(), MAX);
        List<List<PaperCard>> packs = cube.deal(42L, 6);
        assertEquals(6, packs.size());
        assertTrue(packs.stream().allMatch(p -> p.size() == Cube.PACK));
        Map<String, Integer> dealt = count(packs.stream().flatMap(List::stream).toList());
        assertEquals(45, dealt.size());
        assertTrue(dealt.values().stream().allMatch(n -> n == 2), dealt.toString());

        assertEquals(packs, cube.deal(42L, 6), "same seed, same packs");
        assertEquals(packs.subList(0, 2), cube.deal(42L, 2), "a pack does not depend on the number of packs");
        assertNotEquals(packs, cube.deal(43L, 6));
        assertThrows(Cube.CubeException.class, () -> cube.deal(42L, 7));
    }

    @Test
    void draftsWithAiPlayersAndReplaysFromTheLogAlone() throws Exception {
        DraftEngine e = play(DraftSetList.of(Cube.fromText("Small", list90(), MAX)), 42L, 2);
        assertEquals(45, e.pool(0).size());
        assertEquals(45, e.pool(1).size());
        List<PaperCard> all = new ArrayList<>(e.pool(0));
        all.addAll(e.pool(1));
        assertTrue(count(all).values().stream().allMatch(n -> n == 2));
        assertEquals(40, e.aiDeck(1).getMain().countAll());

        String json = ProtocolJson.mapper().writeValueAsString(e.log());
        DraftLog log = DraftReplayMain.readLog(json);
        assertNull(DraftReplayer.problem(log));
        assertEquals("", log.setCode());
        assertEquals(90, log.cube().cards().size());
        DraftReplay replay = DraftReplayer.replay(DraftSetList.fromLog(log), log, null);
        assertNull(replay.firstDifference());
        assertEquals("Small", replay.setName());
        assertTrue(replay.sets().isEmpty());
    }

    /** 8 seats, and the log still fits into one message for the replay (FT_MAX_MESSAGE_BYTES). */
    @Test
    void draftsOneOfForgesCubesWithEightSeats() throws Exception {
        DraftEngine e = play(DraftSetList.of(cube("LSVCube")), 7L, 8);
        assertEquals(360, e.picks().size());
        for (int seat = 1; seat < 8; seat++) {
            assertEquals(40, e.aiDeck(seat).getMain().countAll());
        }
        int bytes = ProtocolJson.mapper().writeValueAsBytes(e.log()).length;
        assertTrue(bytes < 60000, bytes + " bytes");
        DraftEngine again = DraftEngine.replay(DraftSetList.fromLog(e.log()), e.log());
        assertEquals(e.picks(), again.picks());
    }

    @Test
    void refusesALogWhoseCubeDoesNotFitItsSeats() {
        DraftLog log = play(DraftSetList.of(Cube.fromText("Small", list90(), MAX)), 42L, 2)
                .log();
        DraftLog short1 = new DraftLog(
                log.format(),
                log.setCode(),
                log.seed(),
                log.seats(),
                log.picks(),
                null,
                new forgetable.gateway.protocol.DraftLogCube(
                        "Small", log.cube().cards().subList(1, 90)));
        assertNotNull(DraftReplayer.problem(short1));
    }

    @Test
    void sealedPoolsComeFromTheCube() {
        SealedPools pools = new SealedPools(DraftSetList.of(cube("LSVCube")), 5L, 4);
        List<PaperCard> all = new ArrayList<>();
        for (int seat = 0; seat < 4; seat++) {
            assertEquals(90, pools.pool(seat).size());
            all.addAll(pools.pool(seat));
        }
        assertTrue(count(all).values().stream().allMatch(n -> n == 1), "a singleton cube deals no card twice");
        assertEquals(40, pools.aiDeck(1).getMain().countAll());
    }

    /** Cubes are rated by Forge's ranking for cubes, sets by their own; the switch leaves nothing behind. */
    @Test
    void ratesCubeCardsByForgesCubeRanking() {
        PaperCard lotus = forge.StaticData.instance().getCommonCards().getCard("Black Lotus");
        Integer inCube = DraftCards.rating(lotus, true);
        assertNotNull(inCube);
        assertTrue(inCube >= 99, "Black Lotus: " + inCube);
        assertNull(IBoosterDraft.CUSTOM_RANKINGS_FILE[0]);
        assertFalse(DraftTips.topPicks(cube("LSVCube").deal(1L, 1).get(0), List.of(), true)
                .isEmpty());
        assertNull(IBoosterDraft.CUSTOM_RANKINGS_FILE[0]);
    }
}
