package forgetable.gateway.draft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.card.CardEdition;
import forge.item.PaperCard;
import forge.util.MyRandom;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftPick;
import forgetable.gateway.protocol.DraftSet;
import forgetable.gateway.protocol.DraftTheme;
import forgetable.gateway.protocol.ProtocolJson;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Reproducibility of a Forge draft: same seed and human picks = same packs, AI picks and pools. No network. */
class DraftEngineTest {

    private static CardEdition set;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        set = DraftSets.find(Config.draftDefaultSet());
    }

    /** 8 seats; the listed ones are human. */
    private static List<DraftLogSeat> seats(int... humans) {
        List<DraftLogSeat> seats = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            boolean human = false;
            for (int h : humans) {
                human |= h == i;
            }
            seats.add(new DraftLogSeat(i, human ? "human" : "ai", (human ? "Player " : "AI ") + i));
        }
        return seats;
    }

    /** First packs of all seats, by card name. */
    private static List<List<String>> firstPacks(DraftEngine e) {
        List<List<String>> packs = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            // AI seats have picked already; their pack is gone from view, so look at the log plus pools.
            packs.add(e.pack(i).stream().map(PaperCard::getName).toList());
        }
        return packs;
    }

    /** Plays the draft to the end: human seats pick "randomly" from a fixed generator, in the given seat order. */
    private static DraftEngine play(long seed, List<DraftLogSeat> seats, int[] humanOrder, long pickSeed) {
        DraftEngine e = new DraftEngine(set, seed, seats);
        Random choices = new Random(pickSeed);
        while (!e.isFinished()) {
            int step = e.step();
            // Choose all picks first, so the generator is used the same way whatever the click order.
            int[] index = new int[8];
            for (int seat : sorted(humanOrder)) {
                index[seat] = choices.nextInt(e.pack(seat).size());
            }
            for (int seat : humanOrder) {
                if (!e.isFinished() && e.step() == step && !e.hasPicked(seat)) {
                    e.pick(seat, step, index[seat]);
                }
            }
        }
        return e;
    }

    private static int[] sorted(int[] seats) {
        int[] copy = seats.clone();
        java.util.Arrays.sort(copy);
        return copy;
    }

    private static List<List<String>> pools(DraftEngine e) {
        List<List<String>> pools = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            pools.add(e.pool(i).stream().map(PaperCard::toString).toList());
        }
        return pools;
    }

    @Test
    void sameSeedGivesSamePacksAndAiPicksDifferentSeedDoesNot() {
        DraftEngine a = new DraftEngine(set, 42L, seats(0));
        DraftEngine b = new DraftEngine(set, 42L, seats(0));
        DraftEngine c = new DraftEngine(set, 43L, seats(0));
        assertEquals(firstPacks(a), firstPacks(b));
        assertEquals(a.picks(), b.picks(), "AI first picks");
        assertNotEquals(firstPacks(a), firstPacks(c));

        DraftEngine fullA = play(42L, seats(0), new int[] {0}, 7);
        DraftEngine fullB = play(42L, seats(0), new int[] {0}, 7);
        assertTrue(fullA.isFinished());
        int packSize = firstPacks(a).get(0).size();
        assertEquals(3 * packSize * 8, fullA.picks().size(), "every card of 3 packs per seat was picked");
        for (int seat = 0; seat < 8; seat++) {
            assertEquals(3 * packSize, fullA.pool(seat).size());
        }
        assertEquals(fullA.picks(), fullB.picks());
        assertEquals(pools(fullA), pools(fullB));
        assertEquals(
                fullA.aiDeck(3).getMain().toCardList("\n"),
                fullB.aiDeck(3).getMain().toCardList("\n"));
    }

    @Test
    void orderOfHumanPicksWithinAStepDoesNotChangeTheResult() {
        DraftEngine ab = play(5L, seats(0, 3, 6), new int[] {0, 3, 6}, 11);
        DraftEngine ba = play(5L, seats(0, 3, 6), new int[] {6, 0, 3}, 11);
        assertEquals(ab.picks(), ba.picks());
        assertEquals(pools(ab), pools(ba));
    }

    @Test
    void seedPlusPickLogReplaysTheWholeDraft() {
        DraftEngine live = new DraftEngine(set, 99L, seats(1, 4));
        Random choices = new Random(3);
        while (!live.isFinished()) {
            int step = live.step();
            if (step == 10) {
                live.autoPick(4); // pick timer ran out for seat 4
            }
            if (step == 20) {
                live.setAuto(1, true); // seat 1 handed to the AI ...
            }
            if (step == 30) {
                live.setAuto(1, false); // ... and back
            }
            for (int seat : new int[] {4, 1}) {
                if (!live.isFinished() && live.step() == step && !live.hasPicked(seat)) {
                    live.pick(seat, step, choices.nextInt(live.pack(seat).size()));
                }
            }
        }
        DraftLog log = live.log();
        assertTrue(log.picks().stream().anyMatch(DraftPick::auto));

        DraftEngine replayed = DraftEngine.replay(set, log);
        assertTrue(replayed.isFinished());
        assertEquals(log, replayed.log());
        assertEquals(pools(live), pools(replayed));
    }

    /** The downloaded file is the protocol's DraftLog JSON; it must replay after a round trip. */
    @Test
    void pickLogSurvivesJsonAndReplays() throws Exception {
        DraftEngine live = play(2024L, seats(0, 2), new int[] {2, 0}, 5);
        String json = ProtocolJson.mapper().writerWithDefaultPrettyPrinter().writeValueAsString(live.log());
        java.nio.file.Files.writeString(java.nio.file.Path.of("target/draft-log-sample.json"), json);
        DraftLog back = ProtocolJson.mapper().readValue(json, DraftLog.class);
        assertEquals(live.log(), back);
        assertEquals(pools(live), pools(DraftEngine.replay(set, back)));
    }

    /** Phase 052: one set per pack round; every seat opens the same set in a round, and the log replays. */
    @Test
    void aSetPerRoundOpensEachRoundsSet() throws Exception {
        List<CardEdition> editions = new ArrayList<>(List.of(set));
        for (var s : DraftSets.cached()) {
            if (editions.size() < 3 && !s.code().equals(set.getCode())) {
                editions.add(DraftSets.find(s.code()));
            }
        }
        DraftSetList sets = DraftSetList.perRound(editions);
        assertFalse(sets.single());
        DraftEngine live = new DraftEngine(sets, 77L, seats(0));
        Random choices = new Random(1);
        while (!live.isFinished()) {
            List<PaperCard> pack = live.pack(0);
            if (live.pickInRound() == 1) {
                String code = editions.get(live.round() - 1).getCode();
                long fromRoundSet =
                        pack.stream().filter(c -> c.getEdition().equals(code)).count();
                // A booster may hold a few bonus cards of other sets; most of it is the round's set.
                assertTrue(fromRoundSet > pack.size() / 2, "round " + live.round() + ": " + pack);
            }
            live.pick(0, live.step(), choices.nextInt(pack.size()));
        }
        DraftLog log = live.log();
        assertEquals(set.getCode(), log.setCode());
        assertEquals(sets.codes(), log.setCodes());
        DraftLog back = ProtocolJson.mapper().readValue(ProtocolJson.mapper().writeValueAsString(log), DraftLog.class);
        DraftEngine replayed = DraftEngine.replay(DraftSetList.fromLog(back), back);
        assertEquals(log, replayed.log());
        assertEquals(pools(live), pools(replayed));
    }

    /** A single-set draft writes no setCodes, so its log looks as before phase 052 and old logs replay. */
    @Test
    void singleSetLogsKeepTheirLayout() throws Exception {
        DraftEngine e = new DraftEngine(set, 5L, seats());
        assertNull(e.log().setCodes());
        assertFalse(ProtocolJson.mapper().writeValueAsString(e.log()).contains("setCodes\":["));
        DraftLog old = DraftReplayMain.readLog("{\"format\":1,\"setCode\":\"" + set.getCode()
                + "\",\"seed\":\"5\",\"seats\":[{\"seat\":0,\"kind\":\"ai\",\"name\":\"a\"},"
                + "{\"seat\":1,\"kind\":\"ai\",\"name\":\"b\"}],\"picks\":[]}");
        assertEquals(
                List.of(set.getCode(), set.getCode(), set.getCode()),
                DraftSetList.fromLog(old).codes());
    }

    @Test
    void randomSetsFollowTheSeed() {
        DraftSetList a = DraftSetList.random(42L, null);
        assertEquals(a.codes(), DraftSetList.random(42L, null).codes());
        assertEquals(3, a.codes().stream().distinct().count());
        boolean differs = false;
        for (long seed = 43; seed < 53 && !differs; seed++) {
            differs = !DraftSetList.random(seed, null).codes().equals(a.codes());
        }
        assertTrue(differs, "ten other seeds drew the same sets");
    }

    @Test
    void randomSetsFromATheme() {
        List<String> ids = DraftThemes.list().stream().map(DraftTheme::id).toList();
        assertTrue(ids.containsAll(List.of("CORE_SET", "MASTERS_SET", "RAVNICA", "STANDARD")), ids.toString());
        assertFalse(ids.contains("DEFAULT"), "all sets = no theme");
        for (DraftTheme theme : DraftThemes.list()) {
            List<String> inTheme =
                    DraftThemes.sets(theme.id()).stream().map(DraftSet::code).toList();
            assertEquals(theme.sets(), inTheme.size());
            for (long seed = 1; seed <= 5; seed++) {
                List<String> drawn = DraftSetList.random(seed, theme.id()).codes();
                assertTrue(inTheme.containsAll(drawn), theme.id() + ": " + drawn);
                assertEquals(3, drawn.stream().distinct().count(), theme.id() + ": " + drawn);
            }
        }
    }

    /** Reprint sets (Modern Masters, …) deal full packs, without Chronicles and its small boosters. */
    @Test
    void reprintSetsCanBeDrafted() {
        assertNull(DraftSets.find("CHR"));
        int found = 0;
        for (DraftSet s : DraftSets.cached()) {
            CardEdition edition = DraftSets.find(s.code());
            if (edition.getType() == CardEdition.Type.REPRINT) {
                found++;
                int size = new DraftEngine(edition, 7L, seats(0, 1)).pack(0).size();
                assertTrue(size >= 14, s.code() + " deals packs of " + size);
            }
        }
        assertTrue(found >= 14, "reprint sets: " + found);
    }

    @Test
    void picksAreCheckedAgainstTheCurrentPack() {
        DraftEngine e = new DraftEngine(set, 1L, seats(0, 1));
        int step = e.step();
        int size = e.pack(0).size();
        assertEquals(
                "bad_pick",
                assertThrows(DraftEngine.PickException.class, () -> e.pick(0, step, size))
                        .code());
        assertEquals(
                "bad_pick",
                assertThrows(DraftEngine.PickException.class, () -> e.pick(0, step, -1))
                        .code());
        assertEquals(
                "stale_pick",
                assertThrows(DraftEngine.PickException.class, () -> e.pick(0, step + 1, 0))
                        .code());
        assertEquals(
                "bad_pick",
                assertThrows(DraftEngine.PickException.class, () -> e.pick(2, step, 0))
                        .code(),
                "seat 2 is an AI seat");
        String card = e.pack(0).get(0).getName();
        e.pick(0, step, 0);
        assertEquals(List.of(card), e.pool(0).stream().map(PaperCard::getName).toList());
        assertTrue(e.pack(0).isEmpty(), "waiting for seat 1: no pack shown");
        assertEquals(
                "already_picked",
                assertThrows(DraftEngine.PickException.class, () -> e.pick(0, step, 0))
                        .code());
        e.pick(1, step, 0);
        assertEquals(step + 1, e.step(), "both picked: packs passed");
        assertEquals(size - 1, e.pack(0).size());
        assertEquals(
                "stale_pick",
                assertThrows(DraftEngine.PickException.class, () -> e.pick(1, step, 0))
                        .code());
    }

    /** Other games draw from Forge's shared generator at the same time; the draft must not notice. */
    @Test
    void otherThreadsUsingForgesRandomDoNotDisturbTheDraft() throws InterruptedException {
        DraftEngine quiet = play(77L, seats(0), new int[] {0}, 1);
        AtomicBoolean stop = new AtomicBoolean();
        Thread noise = new Thread(() -> {
            while (!stop.get()) {
                MyRandom.getRandom().nextInt(100);
            }
        });
        noise.start();
        try {
            DraftEngine noisy = play(77L, seats(0), new int[] {0}, 1);
            assertEquals(quiet.picks(), noisy.picks());
            assertEquals(pools(quiet), pools(noisy));
        } finally {
            stop.set(true);
            noise.join();
        }
    }

    @Test
    void seedsAreSixteenHexDigits() {
        assertEquals("000000000000002A", DraftSeeds.format(42L));
        assertEquals(42L, DraftSeeds.parse(" 2a "));
        assertEquals(-1L, DraftSeeds.parse("FFFFFFFFFFFFFFFF"));
        assertThrows(IllegalArgumentException.class, () -> DraftSeeds.parse("xyz"));
        assertThrows(IllegalArgumentException.class, () -> DraftSeeds.parse("12345678901234567"));
        assertNotEquals(DraftSeeds.derive(1L, "pack", 0, 1), DraftSeeds.derive(1L, "pack", 1, 0));
    }
}
