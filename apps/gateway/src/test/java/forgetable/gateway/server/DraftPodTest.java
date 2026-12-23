package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.card.mana.ManaCostShard;
import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.draft.DraftEngine;
import forgetable.gateway.draft.DraftSetList;
import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.CubeChoice;
import forgetable.gateway.protocol.DraftCard;
import forgetable.gateway.protocol.DraftCube;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftSeatState;
import forgetable.gateway.protocol.DraftSet;
import forgetable.gateway.protocol.MatchResult;
import forgetable.gateway.protocol.ProtocolJson;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.protocol.Standing;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * Draft pods driven through Sessions with a fake transport (no WebSocket): lobby, hidden information,
 * reconnect, handing a seat to the AI, pick timer, deck building, pairing. The picking itself is
 * covered by DraftEngineTest.
 */
class DraftPodTest {

    /** Records what the gateway sends to one browser. */
    static final class FakeBrowser implements Session.Transport {
        final List<ServerMessage> got = new CopyOnWriteArrayList<>();
        volatile boolean closed;

        @Override
        public void send(ServerMessage message) {
            got.add(message);
        }

        @Override
        public void close(int statusCode, String reason) {
            closed = true;
        }

        <T extends ServerMessage> T last(Class<T> type) {
            for (int i = got.size() - 1; i >= 0; i--) {
                if (type.isInstance(got.get(i))) {
                    return type.cast(got.get(i));
                }
            }
            return null;
        }

        <T extends ServerMessage> List<T> all(Class<T> type) {
            List<T> out = new ArrayList<>();
            for (ServerMessage m : got) {
                if (type.isInstance(m)) {
                    out.add(type.cast(m));
                }
            }
            return out;
        }

        String lastErrorCode() {
            ServerMessage.ProtocolError e = last(ServerMessage.ProtocolError.class);
            return e == null ? null : e.code();
        }
    }

    record Player(Session session, FakeBrowser browser) {
        void send(ClientMessage m) {
            session.onMessage(m);
        }
    }

    private RoomRegistry registry;
    private GatewaySettings settings;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    private RoomRegistry registry(int pickTimerSeconds) {
        settings = new GatewaySettings(
                List.of(),
                65536,
                1000,
                1000,
                45,
                900,
                120,
                20,
                1800,
                300,
                2000,
                10,
                Path.of("../../decks/backup/green-stompy.txt").toAbsolutePath().normalize(),
                Path.of("no-web-dir"));
        registry = new RoomRegistry(
                settings, null, new DraftSettings(Config.draftDefaultSet(), 8, pickTimerSeconds, 4, 2, 2000));
        return registry;
    }

    @AfterEach
    void shutdown() {
        if (registry != null) {
            registry.shutdown();
        }
    }

    private Player connect() {
        FakeBrowser b = new FakeBrowser();
        return new Player(new Session(b, registry, settings), b);
    }

    private static List<String> names(List<DraftCard> cards) {
        return cards.stream().map(DraftCard::name).toList();
    }

    private static List<String> names(DraftEngine e, int seat, boolean pack) {
        return (pack ? e.pack(seat) : e.pool(seat))
                .stream().map(PaperCard::getName).toList();
    }

    private DraftPod pod(Player p) {
        ServerMessage.DraftJoined j = p.browser.last(ServerMessage.DraftJoined.class);
        return registry.draft(j.code());
    }

    /** Alex hosts a 4-seat draft with seed 2A, Sam joins. */
    private Player[] lobby() {
        registry(0);
        Player alex = connect();
        Player sam = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", null, null, null, "2a", 4));
        String code = alex.browser.last(ServerMessage.DraftJoined.class).code();
        sam.send(new ClientMessage.JoinDraft(code.toLowerCase(), "Sam"));
        return new Player[] {alex, sam};
    }

    @Test
    void lobbyHostSettingsAndStart() {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        assertEquals(1, sam.browser.last(ServerMessage.DraftJoined.class).seat());
        ServerMessage.Draft d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("lobby", d.phase());
        assertNull(d.seed(), "only for the host");
        assertEquals(
                "000000000000002A", alex.browser.last(ServerMessage.Draft.class).seed());
        assertEquals(0, d.host());
        assertEquals(4, d.seats().size());

        sam.send(new ClientMessage.StartDraft());
        assertEquals("not_host", sam.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "zz", 4));
        assertEquals("bad_seed", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 1));
        assertEquals("bad_seats", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 3));
        d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("M21", d.setCode());
        assertEquals(
                "000000000000BEEF", alex.browser.last(ServerMessage.Draft.class).seed());
        assertEquals(3, d.seats().size());

        alex.send(new ClientMessage.StartDraft());
        d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("drafting", d.phase());
        assertEquals("ai", d.seats().get(2).kind());
        assertEquals("AI 1", d.seats().get(2).name());
        assertFalse(d.seats().get(2).picking(), "AI picked at once");
        assertTrue(d.seats().get(0).picking());
        ServerMessage.DraftPack pack = alex.browser.last(ServerMessage.DraftPack.class);
        assertEquals(1, pack.step());
        assertNull(pack.secondsLeft(), "no pick timer");
        assertFalse(pack.cards().isEmpty());
        // Forge's pick tip (phase 060): three different positions in this pack, best first.
        assertEquals(3, pack.topPicks().size());
        assertEquals(3, pack.topPicks().stream().distinct().count());
        assertTrue(
                pack.topPicks().stream()
                        .allMatch(i -> i >= 0 && i < pack.cards().size()),
                pack.topPicks().toString());

        Player late = connect();
        late.send(new ClientMessage.JoinDraft(d.code(), "Kim"));
        assertEquals("draft_not_found", late.browser.lastErrorCode());
    }

    /** CLAUDE.md section 2: a seat sees its own pack and pool, others only counts. */
    @Test
    void eachPlayerSeesOnlyTheirOwnPackAndPool() {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        alex.send(new ClientMessage.StartDraft());
        DraftPod pod = pod(alex);
        DraftEngine engine = pod.engine();
        for (int i = 0; i < 5; i++) {
            assertEquals(
                    names(engine, 0, true),
                    names(alex.browser.last(ServerMessage.DraftPack.class).cards()));
            assertEquals(
                    names(engine, 1, true),
                    names(sam.browser.last(ServerMessage.DraftPack.class).cards()));
            int step = engine.step();
            alex.send(new ClientMessage.DraftPickMessage(step, 0));
            assertTrue(alex.browser.last(ServerMessage.DraftPack.class).cards().isEmpty(), "waiting for Sam");
            sam.send(new ClientMessage.DraftPickMessage(step, 1));
        }
        assertEquals(
                names(engine, 0, false),
                names(alex.browser.last(ServerMessage.DraftPool.class).cards()));
        assertEquals(
                names(engine, 1, false),
                names(sam.browser.last(ServerMessage.DraftPool.class).cards()));
        // Nothing Sam ever received names a card that only Alex has seen.
        Set<String> samSaw = new HashSet<>();
        for (ServerMessage.DraftPack m : sam.browser.all(ServerMessage.DraftPack.class)) {
            samSaw.addAll(names(m.cards()));
        }
        Set<String> alexOnly = new HashSet<>();
        for (ServerMessage.DraftPack m : alex.browser.all(ServerMessage.DraftPack.class)) {
            alexOnly.addAll(names(m.cards()));
        }
        alexOnly.removeAll(samSaw);
        assertFalse(alexOnly.isEmpty());
        for (ServerMessage m : sam.browser.got) {
            String json = ProtocolJson.write(m);
            for (String card : alexOnly) {
                assertFalse(json.contains("\"" + card + "\""), card + " leaked to Sam in " + json);
            }
        }
        for (DraftSeatState s : sam.browser.last(ServerMessage.Draft.class).seats()) {
            // AI seats have already made their pick from the sixth pack.
            assertEquals(s.kind().equals("ai") ? 6 : 5, s.picks());
        }
    }

    @Test
    void stalePicksAndPicksFromOtherCardsAreRefused() {
        Player[] p = lobby();
        Player alex = p[0];
        alex.send(new ClientMessage.StartDraft());
        int size = alex.browser.last(ServerMessage.DraftPack.class).cards().size();
        alex.send(new ClientMessage.DraftPickMessage(1, size));
        assertEquals("bad_pick", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.DraftPickMessage(2, 0));
        assertEquals("stale_pick", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.DraftPickMessage(1, 0));
        alex.send(new ClientMessage.DraftPickMessage(1, 0));
        assertEquals("already_picked", alex.browser.lastErrorCode());
        assertEquals(1, alex.browser.last(ServerMessage.DraftPool.class).cards().size());
    }

    @Test
    void reconnectMidDraftKeepsSeatAndPoolHandToAiAndBack() {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        String samToken = sam.browser.last(ServerMessage.DraftJoined.class).token();
        alex.send(new ClientMessage.StartDraft());
        DraftEngine engine = pod(alex).engine();
        for (int i = 0; i < 3; i++) {
            int step = engine.step();
            alex.send(new ClientMessage.DraftPickMessage(step, 0));
            sam.send(new ClientMessage.DraftPickMessage(step, 0));
        }
        List<String> samPool = names(engine, 1, false);
        sam.session.onClose();
        assertFalse(alex.browser.last(ServerMessage.Draft.class).seats().get(1).connected());
        int step = engine.step();
        alex.send(new ClientMessage.DraftPickMessage(step, 0));
        assertEquals(step, engine.step(), "Sam's seat waits");

        // Sam comes back in a new tab: same seat, same pool, the pack that was waiting.
        Player sam2 = connect();
        sam2.send(new ClientMessage.ResumeDraft(samToken));
        assertEquals(1, sam2.browser.last(ServerMessage.DraftJoined.class).seat());
        assertEquals(
                samPool, names(sam2.browser.last(ServerMessage.DraftPool.class).cards()));
        assertEquals(step, sam2.browser.last(ServerMessage.DraftPack.class).step());
        sam2.send(new ClientMessage.DraftPickMessage(step, 0));
        assertEquals(step + 1, engine.step());

        // Away again: the host hands the seat to the AI, which picks for it until Sam is back.
        sam2.session.onClose();
        Player kim = connect();
        kim.send(new ClientMessage.ResumeDraft("not-a-token"));
        assertEquals("invalid_draft_token", kim.browser.lastErrorCode());
        alex.send(new ClientMessage.HandToAi(1));
        assertTrue(alex.browser.last(ServerMessage.Draft.class).seats().get(1).auto());
        step = engine.step();
        alex.send(new ClientMessage.DraftPickMessage(step, 0));
        assertEquals(step + 1, engine.step(), "the AI picked for Sam");
        assertTrue(engine.picks().stream().anyMatch(pk -> pk.seat() == 1 && pk.auto()));
        Player sam3 = connect();
        sam3.send(new ClientMessage.ResumeDraft(samToken));
        assertFalse(sam3.browser.last(ServerMessage.Draft.class).seats().get(1).auto(), "Sam is back in control");
        // The AI already picked for Sam in this step; from the next pack on Sam picks again.
        step = engine.step();
        alex.send(new ClientMessage.DraftPickMessage(step, 0));
        assertEquals(step + 1, sam3.browser.last(ServerMessage.DraftPack.class).step());
        assertFalse(sam3.browser.last(ServerMessage.DraftPack.class).cards().isEmpty());
        assertTrue(sam3.browser.last(ServerMessage.Draft.class).seats().get(1).picking());
    }

    @Test
    void pickTimerLetsTheAiPick() throws InterruptedException {
        registry(1);
        Player alex = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", null, null, null, "7", 2));
        alex.send(new ClientMessage.StartDraft());
        ServerMessage.DraftPack pack = alex.browser.last(ServerMessage.DraftPack.class);
        assertEquals(1, pack.secondsLeft());
        DraftEngine engine = pod(alex).engine();
        long until = System.currentTimeMillis() + 10_000;
        // Wait for the message, not for engine.step(): the timer's thread picks first and sends the pack after that.
        while (alex.browser.last(ServerMessage.DraftPack.class).step() == 1 && System.currentTimeMillis() < until) {
            Thread.sleep(50);
        }
        assertEquals(2, alex.browser.last(ServerMessage.DraftPack.class).step());
        assertTrue(engine.picks().get(0).auto());
    }

    @Test
    void fullDraftThenDeckAndMatchAgainstAnAiDrafter() {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        alex.send(new ClientMessage.StartDraft());
        DraftPod pod = pod(alex);
        DraftEngine engine = pod.engine();
        while (!engine.isFinished()) {
            int step = engine.step();
            sam.send(new ClientMessage.DraftPickMessage(step, 0));
            alex.send(new ClientMessage.DraftPickMessage(step, 0));
        }
        ServerMessage.Draft d = alex.browser.last(ServerMessage.Draft.class);
        assertEquals("building", d.phase());
        assertTrue(d.seats().get(2).deckOk(), "AI seats have Forge's deck");

        // The pick log replays to the same pools.
        ServerMessage.DraftLogMessage log = sam.browser.last(ServerMessage.DraftLogMessage.class);
        assertNotNull(log);
        DraftEngine replayed = DraftEngine.replay(DraftSets.find(log.log().setCode()), log.log());
        for (int seat = 0; seat < 4; seat++) {
            assertEquals(names(engine, seat, false), names(replayed, seat, false));
        }

        alex.send(new ClientMessage.ChooseOpponent(2));
        assertEquals("no_deck", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.SubmitDraftDeck(List.of(0, 1, 2), List.of(0, 0, 0, 0, 5)));
        ServerMessage.DeckResult small = alex.browser.last(ServerMessage.DeckResult.class);
        assertFalse(small.ok());
        assertEquals(8, small.cardCount());

        checkDeckSuggestion(alex);
        assertNull(sam.browser.last(ServerMessage.SuggestedDeck.class), "only the player who asked gets the answer");
        alex.send(new ClientMessage.SubmitDraftDeck(List.of(0, 0), List.of(0, 0, 0, 0, 40)));
        assertEquals("bad_deck", alex.browser.lastErrorCode());

        List<Integer> main = new ArrayList<>();
        for (int i = 0; i < 23; i++) {
            main.add(i);
        }
        // Forge's land suggestion fills the deck up to 40, with lands only for colours in the mana costs.
        alex.send(new ClientMessage.SuggestLands(main));
        List<Integer> lands =
                alex.browser.last(ServerMessage.SuggestedLands.class).lands();
        assertEquals(5, lands.size());
        assertTrue(lands.stream().mapToInt(Integer::intValue).sum() >= 17, "fills up to 40: " + lands);
        ManaCostShard[] colors = {
            ManaCostShard.WHITE, ManaCostShard.BLUE, ManaCostShard.BLACK, ManaCostShard.RED, ManaCostShard.GREEN
        };
        for (int c = 0; c < colors.length; c++) {
            int symbols = 0;
            for (int i : main) {
                symbols += engine.pool(0).get(i).getRules().getManaCost().getShardCount(colors[c]);
            }
            assertEquals(symbols > 0, lands.get(c) > 0, colors[c] + " in " + lands);
        }
        alex.send(new ClientMessage.SubmitDraftDeck(main, lands));
        assertTrue(alex.browser.last(ServerMessage.DeckResult.class).ok());
        int answers = sam.browser.all(ServerMessage.SuggestedLands.class).size();
        assertEquals(0, answers, "only the player who asked gets the answer");
        alex.send(new ClientMessage.SuggestLands(List.of(0, 999)));
        assertEquals("bad_deck", alex.browser.lastErrorCode());

        alex.send(new ClientMessage.SubmitDraftDeck(main, List.of(3, 3, 3, 4, 4)));
        ServerMessage.DeckResult ok = alex.browser.last(ServerMessage.DeckResult.class);
        assertTrue(ok.ok(), ok.text());
        assertEquals(40, ok.cardCount());

        // Two people: the match starts only when both chose each other.
        sam.send(new ClientMessage.SubmitDraftDeck(main, List.of(3, 3, 3, 4, 4)));
        alex.send(new ClientMessage.ChooseOpponent(1));
        assertEquals(
                1, alex.browser.last(ServerMessage.Draft.class).seats().get(0).opponent());
        assertNull(alex.browser.last(ServerMessage.Joined.class));
        alex.send(new ClientMessage.ChooseOpponent(null));
        assertNull(alex.browser.last(ServerMessage.Draft.class).seats().get(0).opponent());

        // Against an AI drafter: at once, in a normal room with the drafted decks.
        alex.send(new ClientMessage.ChooseOpponent(2));
        ServerMessage.Joined joined = alex.browser.last(ServerMessage.Joined.class);
        assertNotNull(joined, "Alex got a match room");
        ServerMessage.Room room = alex.browser.last(ServerMessage.Room.class);
        assertEquals("playing", room.phase());
        assertEquals("AI 1", room.seats().get(1).name());
        assertEquals("building", pod.phase().json, "the draft stays for further matches");
    }

    /** Phase 061: Forge's deck for the player's own pool is complete, legal and the same every time. */
    private static void checkDeckSuggestion(Player p) {
        p.send(new ClientMessage.SuggestDeck());
        ServerMessage.SuggestedDeck deck = p.browser.last(ServerMessage.SuggestedDeck.class);
        assertNotNull(deck, "error: " + p.browser.lastErrorCode());
        assertEquals(deck.main().size(), deck.main().stream().distinct().count(), "each pool card once");
        p.send(new ClientMessage.SubmitDraftDeck(deck.main(), deck.lands()));
        ServerMessage.DeckResult result = p.browser.last(ServerMessage.DeckResult.class);
        assertTrue(result.ok(), result.text());
        assertEquals(40, result.cardCount());
        p.send(new ClientMessage.SuggestDeck());
        assertEquals(deck, p.browser.last(ServerMessage.SuggestedDeck.class));
    }

    /** Waits up to 60 s for a message of this type (replays run on a thread of their own). */
    private static <T extends ServerMessage> T await(FakeBrowser b, Class<T> type) throws InterruptedException {
        for (int i = 0; i < 600 && b.last(type) == null; i++) {
            Thread.sleep(100);
        }
        return b.last(type);
    }

    @Test
    void replayIsRefusedWhileTheDraftRunsAndShowsAllPacksAfterwards() throws InterruptedException {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        Player outsider = connect();
        // Knowing the seed (e.g. from the host) must not show the packs of a draft that has not ended.
        DraftLog guess = new DraftLog(
                DraftLog.FORMAT,
                Config.draftDefaultSet(),
                "000000000000002A",
                List.of(
                        new DraftLogSeat(0, "human", "Alex"),
                        new DraftLogSeat(1, "human", "Sam"),
                        new DraftLogSeat(2, "ai", "x"),
                        new DraftLogSeat(3, "ai", "y")),
                List.of());
        outsider.send(new ClientMessage.ReplayDraft(guess));
        assertEquals("replay_running", outsider.browser.lastErrorCode());
        alex.send(new ClientMessage.StartDraft());
        outsider.send(new ClientMessage.ReplayDraft(guess));
        assertEquals("replay_running", outsider.browser.lastErrorCode());
        assertTrue(outsider.browser.all(ServerMessage.DraftReplayMessage.class).isEmpty());

        DraftEngine engine = pod(alex).engine();
        while (!engine.isFinished()) {
            int step = engine.step();
            sam.send(new ClientMessage.DraftPickMessage(step, 0));
            alex.send(new ClientMessage.DraftPickMessage(step, 0));
        }
        DraftLog log = sam.browser.last(ServerMessage.DraftLogMessage.class).log();
        outsider.send(new ClientMessage.ReplayDraft(log));
        ServerMessage.DraftReplayMessage r = await(outsider.browser, ServerMessage.DraftReplayMessage.class);
        assertNotNull(r, "no replay within 60 s");
        assertNull(r.replay().firstDifference());
        assertEquals(log.picks(), r.replay().picks());
        assertEquals(engine.step(), r.replay().steps().size(), "one entry per step");

        outsider.send(
                new ClientMessage.ReplayDraft(new DraftLog(DraftLog.FORMAT, "NOPE", "2A", log.seats(), List.of())));
        assertEquals("bad_set", outsider.browser.lastErrorCode());
    }

    @Test
    void sameSeedSameSettingsSameFirstPack() {
        registry(0);
        Player a = connect();
        Player b = connect();
        a.send(new ClientMessage.CreateDraft("A", null, null, null, "C0FFEE", 3));
        b.send(new ClientMessage.CreateDraft("B", null, null, null, "c0ffee", 3));
        a.send(new ClientMessage.StartDraft());
        b.send(new ClientMessage.StartDraft());
        assertEquals(
                names(a.browser.last(ServerMessage.DraftPack.class).cards()),
                names(b.browser.last(ServerMessage.DraftPack.class).cards()));
        assertEquals(2, registry.draftCount());
    }

    /** Phase 052: random sets come from the seed and a new seed draws new ones; a set per round is checked. */
    @Test
    void lobbySetModes() {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        ServerMessage.Draft d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("one", d.setMode());
        assertEquals(
                List.of(d.setCode(), d.setCode(), d.setCode()),
                d.sets().stream().map(DraftSet::code).toList());

        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 4, "random", null, null));
        d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("random", d.setMode());
        List<String> drawn = d.sets().stream().map(DraftSet::code).toList();
        assertEquals(DraftSetList.random(0xBEEFL, null).codes(), drawn);
        assertEquals(3, drawn.stream().distinct().count());
        assertEquals(drawn.get(0), d.setCode());
        assertTrue(d.setName().contains(" / "), d.setName());

        List<List<String>> seen = new ArrayList<>(List.of(drawn));
        for (int i = 0; i < 5; i++) { // "Draw new sets" = new random seed
            alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", null, 4, "random", null, null));
            seen.add(sam.browser.last(ServerMessage.Draft.class).sets().stream()
                    .map(DraftSet::code)
                    .toList());
        }
        assertTrue(seen.stream().distinct().count() > 1, "six seeds drew the same sets: " + seen);

        // A theme limits the draw; it is forgotten with another set mode.
        alex.send(new ClientMessage.GetDraftSets());
        assertTrue(alex.browser.last(ServerMessage.DraftSets.class).themes().stream()
                .anyMatch(t -> t.id().equals("RAVNICA")));
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 4, "random", null, null, "RAVNICA"));
        d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("RAVNICA", d.theme());
        assertEquals(
                DraftSetList.random(0xBEEFL, "RAVNICA").codes(),
                d.sets().stream().map(DraftSet::code).toList());
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 4, "random", null, null, "NOPE"));
        assertEquals("bad_set", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 4, "one", null, null, "RAVNICA"));
        assertNull(sam.browser.last(ServerMessage.Draft.class).theme());

        alex.send(new ClientMessage.ConfigureDraft(
                "draft", 3, "M21", "BEEF", 4, "perRound", List.of("M21", "FDN"), null));
        assertEquals("bad_set", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft(
                "draft", 3, "M21", "BEEF", 4, "perRound", List.of("M21", "NOPE", "FDN"), null));
        assertEquals("bad_set", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", "BEEF", 4, "mixed", null, null));
        assertEquals("bad_set", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft(
                "draft", 3, "M21", "BEEF", 4, "perRound", List.of("M21", "fdn", "M21"), null));
        d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("perRound", d.setMode());
        assertEquals(
                List.of("M21", "FDN", "M21"),
                d.sets().stream().map(DraftSet::code).toList());

        alex.send(new ClientMessage.StartDraft());
        assertEquals(1, sam.browser.last(ServerMessage.Draft.class).round());
        assertEquals(List.of("M21", "FDN", "M21"), pod(alex).engine().sets().codes());
    }

    /** A cube: chosen in the lobby, refused with unknown cards or for too many seats, its list never sent to others. */
    @Test
    void draftFromACube() {
        Player[] p = lobby();
        Player alex = p[0];
        Player sam = p[1];
        alex.send(cube(4, null));
        assertEquals("bad_cube", alex.browser.lastErrorCode());
        alex.send(cube(4, new CubeChoice("no such cube", null, null)));
        assertEquals("bad_cube", alex.browser.lastErrorCode());
        alex.send(cube(4, new CubeChoice(null, "Mine", "Lihgtning Bolt")));
        assertTrue(alex.browser.last(ServerMessage.ProtocolError.class).text().contains("Lihgtning Bolt"));

        alex.send(new ClientMessage.GetDraftSets());
        List<String> names = alex.browser.last(ServerMessage.DraftSets.class).cubes().stream()
                .map(DraftCube::id)
                .toList();
        assertTrue(names.contains("LSVCube"));

        // 100 cards: enough for 2 seats, not for 4.
        alex.send(cube(4, new CubeChoice(null, "Mine", "60 Shock\n40 Opt")));
        ServerMessage.Draft d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("cube", d.setMode());
        assertEquals("Mine", d.setName());
        assertEquals("", d.setCode());
        assertEquals(new DraftCube(null, "Mine", 100, 2, 1, List.of()), d.cube());
        alex.send(new ClientMessage.StartDraft());
        assertEquals("cube_too_small", alex.browser.lastErrorCode());

        alex.send(cube(2, null)); // only the seats change
        assertFalse(sam.browser.got.stream().anyMatch(m -> ProtocolJson.write(m).contains("Shock")));
        alex.send(new ClientMessage.StartDraft());
        assertEquals(15, sam.browser.last(ServerMessage.DraftPack.class).cards().size());
        assertEquals(100, sam.browser.last(ServerMessage.Draft.class).cube().cards());

        // Sealed needs twice as many cards.
        Player kim = connect();
        kim.send(new ClientMessage.CreateDraft("Kim", "sealed", 3, null, "5EA1ED", 2));
        kim.send(new ClientMessage.ConfigureDraft(
                "sealed", 3, "", "5EA1ED", 2, "cube", null, new CubeChoice("LSVCube", null, null)));
        kim.send(new ClientMessage.StartDraft());
        assertEquals(90, kim.browser.last(ServerMessage.DraftPool.class).cards().size());
    }

    private static ClientMessage cube(int seats, CubeChoice cube) {
        return new ClientMessage.ConfigureDraft("draft", 3, "", "BEEF", seats, "cube", null, cube);
    }

    /** Phase 052: sealed with a set per round opens two boosters of each set. */
    @Test
    void sealedWithASetPerRound() {
        registry(0);
        Player alex = connect();
        alex.send(new ClientMessage.CreateDraft(
                "Alex", "sealed", 1, null, "5EA1ED", 2, "perRound", List.of("M21", "FDN", "FDN")));
        alex.send(new ClientMessage.StartDraft());
        List<DraftCard> pool = alex.browser.last(ServerMessage.DraftPool.class).cards();
        long m21 = pool.stream().filter(c -> "M21".equals(c.setCode())).count();
        long fdn = pool.stream().filter(c -> "FDN".equals(c.setCode())).count();
        // two of six boosters from M21, four from FDN (a booster may hold a few bonus cards of other sets)
        assertTrue(m21 >= 20 && m21 < fdn, "M21 " + m21 + ", FDN " + fdn);
    }

    /** Phase 012: a sealed pod goes straight to deck building; each player gets only their own pool. */
    @Test
    void sealedPodOpensPoolsAndGoesStraightToDeckBuilding() {
        registry(0);
        Player alex = connect();
        Player sam = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", "sealed", 1, null, "5EA1ED", 3));
        ServerMessage.Draft d = alex.browser.last(ServerMessage.Draft.class);
        assertEquals("sealed", d.format());
        assertEquals(1, d.bestOf());
        alex.send(new ClientMessage.ConfigureDraft("chaos", 3, d.setCode(), "5EA1ED", 3));
        assertEquals("bad_format", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("sealed", 2, d.setCode(), "5EA1ED", 3));
        assertEquals("bad_best_of", alex.browser.lastErrorCode());
        alex.send(new ClientMessage.ConfigureDraft("sealed", 3, d.setCode(), "5EA1ED", 3));
        assertEquals(3, alex.browser.last(ServerMessage.Draft.class).bestOf());
        sam.send(new ClientMessage.JoinDraft(d.code(), "Sam"));
        alex.send(new ClientMessage.StartDraft());

        d = sam.browser.last(ServerMessage.Draft.class);
        assertEquals("building", d.phase());
        assertTrue(d.seats().get(2).deckOk(), "the AI seat has Forge's sealed deck");
        assertNull(alex.browser.last(ServerMessage.DraftPack.class), "no packs to pick from");
        assertNull(sam.browser.last(ServerMessage.DraftLogMessage.class), "no pick log in sealed");
        checkDeckSuggestion(sam);
        List<String> alexPool =
                names(alex.browser.last(ServerMessage.DraftPool.class).cards());
        List<String> samPool =
                names(sam.browser.last(ServerMessage.DraftPool.class).cards());
        assertEquals(alexPool.size(), d.seats().get(0).picks());
        assertTrue(alexPool.size() >= 60, "six boosters: " + alexPool.size());
        assertTrue(d.results().isEmpty());
        assertEquals(3, d.standings().size());

        // CLAUDE.md section 2: nothing Sam receives names a card that only Alex opened.
        Set<String> alexOnly = new HashSet<>(alexPool);
        alexOnly.removeAll(samPool);
        assertFalse(alexOnly.isEmpty());
        for (ServerMessage m : sam.browser.got) {
            String json = ProtocolJson.write(m);
            for (String card : alexOnly) {
                assertFalse(json.contains("\"" + card + "\""), card + " leaked to Sam in " + json);
            }
        }

        // Same set and seed: the same pool for the same seat.
        Player kim = connect();
        kim.send(new ClientMessage.CreateDraft("Kim", "sealed", 3, d.setCode(), "5ea1ed", 2));
        kim.send(new ClientMessage.StartDraft());
        assertEquals(
                alexPool, names(kim.browser.last(ServerMessage.DraftPool.class).cards()));

        List<Integer> main = new ArrayList<>();
        for (int i = 0; i < 23; i++) {
            main.add(i);
        }
        alex.send(new ClientMessage.SubmitDraftDeck(main, List.of(4, 4, 3, 3, 3)));
        assertTrue(alex.browser.last(ServerMessage.DeckResult.class).ok());
    }

    private static final String SECRET = "3F2A09C1D4E5B677";

    /** Nothing this browser ever received contains the seed, in whatever message and spelling. */
    private static void assertNeverGot(FakeBrowser browser, String seed) {
        for (ServerMessage m : browser.got) {
            String json = ProtocolJson.write(m);
            assertFalse(json.toUpperCase(Locale.ROOT).contains(seed), "the seed is in " + json);
        }
    }

    private static void pickToTheEnd(DraftEngine engine, Player a, Player b) {
        while (!engine.isFinished()) {
            int step = engine.step();
            a.send(new ClientMessage.DraftPickMessage(step, 0));
            b.send(new ClientMessage.DraftPickMessage(step, 0));
        }
    }

    /** Whoever knows the seed can look up every pack, so a guest never gets it before the last pick. */
    @Test
    void aGuestGetsTheSeedOfADraftOnlyAfterTheLastPick() {
        registry(0);
        Player alex = connect();
        Player sam = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", null, null, null, SECRET, 2));
        assertEquals(SECRET, alex.browser.last(ServerMessage.Draft.class).seed(), "the host typed it");
        sam.send(new ClientMessage.JoinDraft(
                alex.browser.last(ServerMessage.DraftJoined.class).code(), "Sam"));
        alex.send(new ClientMessage.StartDraft());
        assertNull(alex.browser.last(ServerMessage.Draft.class).seed(), "hidden from everybody while drafting");
        DraftEngine engine = pod(alex).engine();
        int step = engine.step();
        sam.send(new ClientMessage.DraftPickMessage(step, 0));
        sam.send(new ClientMessage.DraftPickMessage(step, 99)); // an error message must not name it either
        assertNotNull(sam.browser.lastErrorCode());
        Player again = connect(); // Sam reloads the page in the middle of the draft
        again.send(new ClientMessage.ResumeDraft(
                sam.browser.last(ServerMessage.DraftJoined.class).token()));
        assertNotNull(again.browser.last(ServerMessage.DraftPack.class));
        assertNeverGot(sam.browser, SECRET);
        assertNeverGot(again.browser, SECRET);

        pickToTheEnd(engine, alex, again);
        assertEquals(SECRET, again.browser.last(ServerMessage.Draft.class).seed());
        assertEquals(
                SECRET,
                again.browser.last(ServerMessage.DraftLogMessage.class).log().seed());
    }

    /** Players choose freely whom they play and how often, so nobody can tell when the last sealed match is over. */
    @Test
    void theSeedOfASealedPodStaysSecret() {
        registry(0);
        Player alex = connect();
        Player sam = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", "sealed", 1, null, SECRET, 2));
        sam.send(new ClientMessage.JoinDraft(
                alex.browser.last(ServerMessage.DraftJoined.class).code(), "Sam"));
        alex.send(new ClientMessage.StartDraft());
        assertNull(alex.browser.last(ServerMessage.Draft.class).seed());
        checkDeckSuggestion(sam);
        pod(alex).recordResult(new MatchResult(0, 1, 1, 0, 0));
        DraftLog guess = new DraftLog(
                DraftLog.FORMAT,
                Config.draftDefaultSet(),
                SECRET,
                List.of(new DraftLogSeat(0, "human", "Alex"), new DraftLogSeat(1, "human", "Sam")),
                List.of());
        sam.send(new ClientMessage.ReplayDraft(guess));
        assertEquals("replay_running", sam.browser.lastErrorCode());
        Player again = connect();
        again.send(new ClientMessage.ResumeDraft(
                sam.browser.last(ServerMessage.DraftJoined.class).token()));
        assertEquals("building", again.browser.last(ServerMessage.Draft.class).phase());
        assertNeverGot(sam.browser, SECRET);
        assertNeverGot(again.browser, SECRET);
    }

    /** A random seed is told nobody, not even the host; their other changes keep it, so the drawn sets stay. */
    @Test
    void aRandomSeedIsOnlyCalledRandom() {
        registry(0);
        Player alex = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", null, null, null, null, 2, "random", null));
        ServerMessage.Draft d = alex.browser.last(ServerMessage.Draft.class);
        assertNull(d.seed());
        for (int seats = 3; seats <= 8; seats++) {
            alex.send(new ClientMessage.ConfigureDraft(
                    "draft", 3, d.setCode(), null, seats, "random", null, null, null, true));
            assertEquals(
                    seats, alex.browser.last(ServerMessage.Draft.class).seats().size());
            assertEquals(d.sets(), alex.browser.last(ServerMessage.Draft.class).sets());
        }
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", SECRET, 2));
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", null, 3, "one", null, null, null, true));
        assertEquals(SECRET, alex.browser.last(ServerMessage.Draft.class).seed(), "a typed one is kept as typed");
        alex.send(new ClientMessage.ConfigureDraft("draft", 3, "M21", null, 3));
        assertNull(alex.browser.last(ServerMessage.Draft.class).seed());
    }

    /** The next host does not learn the seed the last one typed, and the last one cannot use it any more. */
    @Test
    void aNewHostDoesNotGetTheSeedOfTheOldOne() {
        registry(0);
        Player alex = connect();
        Player sam = connect();
        alex.send(new ClientMessage.CreateDraft("Alex", null, null, null, SECRET, 2));
        sam.send(new ClientMessage.JoinDraft(
                alex.browser.last(ServerMessage.DraftJoined.class).code(), "Sam"));
        DraftPod pod = pod(sam);
        alex.send(new ClientMessage.LeaveDraft());
        assertEquals(1, sam.browser.last(ServerMessage.Draft.class).host());
        assertNull(sam.browser.last(ServerMessage.Draft.class).seed());
        assertFalse(pod.keepsSeedSecret(Long.parseUnsignedLong(SECRET, 16)), "the pod has a new seed");
        sam.send(new ClientMessage.StartDraft());
        assertNeverGot(sam.browser, SECRET);
    }

    /** Phase 012: standings count matches and games; best first. */
    @Test
    void standingsCountMatchesAndGames() {
        Player[] p = lobby();
        DraftPod pod = pod(p[0]);
        pod.recordResult(new MatchResult(0, 1, 1, 2, 1));
        pod.recordResult(new MatchResult(2, 0, 0, 2, 0));
        pod.recordResult(new MatchResult(3, 1, 0, 0, null)); // nobody won (both left)
        ServerMessage.Draft d = p[1].browser.last(ServerMessage.Draft.class);
        assertEquals(3, d.results().size());
        List<Standing> rows = d.standings();
        // Seat 0: 1-1 in matches, 3-2 in games; seat 1: 1-0, 2-1. Same match wins: fewer match losses first.
        assertEquals(List.of(1, 0, 3, 2), rows.stream().map(Standing::seat).toList());
        assertEquals(new Standing(1, 1, 0, 2, 1), rows.get(0));
        assertEquals(new Standing(0, 1, 1, 3, 2), rows.get(1));
        assertEquals(new Standing(3, 0, 0, 0, 0), rows.get(2));
        assertEquals(new Standing(2, 0, 1, 0, 2), rows.get(3));
    }
}
