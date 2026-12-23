package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.SeatBackground;
import forgetable.gateway.protocol.SeatState;
import forgetable.gateway.protocol.ServerMessage;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

/** Rooms in the lobby, without a running game: codes, tokens, seats, limits, decks, cleanup. */
class RoomRegistryTest {

    private static final String DECK = "56 Mountain\n4 Lightning Bolt";

    private RoomRegistry registry;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir()); // the card database is needed to check decks
    }

    private RoomRegistry registry(int maxRooms) {
        registry = new RoomRegistry(new GatewaySettings(
                List.of(),
                65536,
                20,
                40,
                45,
                900,
                120,
                maxRooms,
                1800,
                300,
                2000,
                10,
                Path.of("../../decks/backup/green-stompy.txt").toAbsolutePath().normalize(),
                Path.of("no-web-dir")));
        return registry;
    }

    @AfterEach
    void shutdown() {
        if (registry != null) {
            registry.shutdown();
        }
    }

    @Test
    void codesAreSixUnambiguousCharactersAndJoinIgnoresCase() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership alex = r.create("Alex", "human", null, null, null, null);
        assertTrue(alex.room().code.matches("[A-HJ-NP-Z2-9]{6}"), alex.room().code);
        RoomRegistry.Membership sam = r.join(" " + alex.room().code.toLowerCase() + " ", "Sam");
        assertSame(alex.room(), sam.room());
        assertEquals(1, sam.seat().index);
        assertNotEquals(alex.token(), sam.token());
    }

    /** Someone joining by code has sent their own deck before they know the mode: it is ignored, not refused. */
    @Test
    void inMomirBasicForgeBuildsEveryDeck() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership alex = r.create("Alex", "human", null, null, "momirBasic", 3);
        RoomRegistry.Membership sam = r.join(alex.room().code, "Sam");
        for (RoomRegistry.Membership m : List.of(alex, sam)) {
            var result = m.room().setDeck(m.seat(), DECK);
            assertTrue(result.ok(), result.toString());
            assertEquals(60, result.cardCount());
            assertEquals(12, m.seat().deck.getMain().countByName("Mountain"));
        }
    }

    @Test
    void fullRoomAiRoomAndUnknownCodeLookTheSame() {
        RoomRegistry r = registry(20);
        String human = r.create("Alex", "human", null, null, null, null).room().code;
        r.join(human, "Sam");
        String ai = r.create("Kim", "ai", null, null, null, null).room().code;
        assertCode("room_not_found", () -> r.join(human, "Third"));
        assertCode("room_not_found", () -> r.join(ai, "Third"));
        assertCode("room_not_found", () -> r.join("ZZZZZZ", "Third"));
    }

    @Test
    void tokensAreStoredOnlyAsHashAndResumeTheSeat() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "human", null, null, null, null);
        assertEquals(43, m.token().length(), "32 bytes base64url without padding");
        assertFalse(r.knownTokenHashes().contains(m.token()));
        assertTrue(r.knownTokenHashes().contains(RoomRegistry.hash(m.token())));
        assertSame(m.seat(), r.resume(m.token()).seat());
        assertCode("invalid_token", () -> r.resume("wrong"));
        assertCode("invalid_token", () -> r.resume(null));
    }

    @Test
    void sameNameGetsANumber() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership a = r.create("Alex", "human", null, null, null, null);
        RoomRegistry.Membership b = r.join(a.room().code, "alex");
        assertEquals("alex 2", b.seat().name);
    }

    @Test
    void maxRoomsIsEnforced() {
        RoomRegistry r = registry(2);
        r.create("A", "human", null, null, null, null);
        r.create("B", "ai", null, null, null, null);
        assertCode("too_many_rooms", () -> r.create("C", "human", null, null, null, null));
    }

    @Test
    void invalidAiDeckCreatesNoRoom() {
        RoomRegistry r = registry(20);
        assertCode("invalid_deck", () -> r.create("A", "ai", "4 No Such Card", null, null, null));
        assertCode("bad_message", () -> r.create("A", "robot", null, null, null, null));
        assertCode("bad_message", () -> r.create("A", "ai", null, "godlike", null, null));
        assertCode("bad_message", () -> r.create("A", "human", null, null, "planechase", null));
        // Phase 039: a constructed deck does not fit a Commander room, a Commander deck not a constructed one.
        assertCode("invalid_deck", () -> r.create("A", "ai", "4 Lightning Bolt\n56 Mountain", null, "commander", null));
        assertCode(
                "invalid_deck",
                () -> r.create("A", "ai", "99 Mountain\nCommander\n1 Krenko, Mob Boss", null, null, null));
        assertEquals(0, r.roomCount());
    }

    /**
     * FT_MAX_DECK_CARDS (1000): Forge makes an object of every card when a game starts, so one line of text could fill
     * the memory of all rooms. Main deck, sideboard and commander count together.
     */
    @Test
    void decksHaveAnUpperLimit() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "human", null, null, null, null);
        Room room = m.room();
        ServerMessage.DeckResult full = room.setDeck(m.seat(), "990 Mountain\nSideboard\n10 Mountain");
        assertTrue(full.ok(), full.text());
        assertEquals(990, full.cardCount());
        for (String tooLarge : List.of(
                "991 Mountain\nSideboard\n10 Mountain",
                "990 Mountain\nSideboard\n10 Mountain\nCommander\n1 Krenko, Mob Boss",
                "2000000000 Mountain",
                "2000000000 Mountain\nSideboard\n2000000000 Mountain")) { // the sum is more than an int can hold
            ServerMessage.DeckResult refused = room.setDeck(m.seat(), tooLarge);
            assertFalse(refused.ok(), tooLarge);
            assertTrue(refused.text().contains("at most 1000 cards"), refused.text());
            assertFalse(room.view().seats().get(0).deckOk(), "the seat has no deck: " + tooLarge);
        }
        ServerMessage.DeckResult unreadable = room.setDeck(m.seat(), "99999999999 Mountain");
        assertFalse(unreadable.ok());
        assertTrue(unreadable.text().contains("too many cards"), unreadable.text());

        r.create("B", "ai", "1000 Mountain", null, null, null);
        int rooms = r.roomCount();
        assertCode("invalid_deck", () -> r.create("B", "ai", "1001 Mountain", null, null, null));
        assertCode("invalid_deck", () -> r.create("B", "ai", "2000000000 Mountain", null, null, null));
        assertEquals(rooms, r.roomCount());
    }

    @Test
    void deckAndReadyRules() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "human", null, null, null, null);
        Room room = m.room();
        assertCode("no_deck", () -> room.setReady(m.seat(), true));

        ServerMessage.DeckResult bad = room.setDeck(m.seat(), "4 Lightnig Bolt");
        assertFalse(bad.ok());
        assertTrue(bad.text().contains("Lightnig Bolt"), bad.text());

        ServerMessage.DeckResult good = room.setDeck(m.seat(), DECK);
        assertTrue(good.ok());
        assertEquals(60, good.cardCount());
        assertFalse(room.setReady(m.seat(), true), "must not start while seat 1 is free");
        assertEquals(Room.Phase.LOBBY, room.phase());
        assertTrue(room.view().seats().get(0).ready());

        room.setDeck(m.seat(), DECK);
        assertFalse(room.view().seats().get(0).ready(), "a new deck resets ready");
    }

    @Test
    void cardBackIsShownToTheRoomAndOnlyItsShapeIsChecked() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "ai", null, null, null, null);
        Room room = m.room();
        assertNull(room.view().seats().get(0).cardBack());
        room.setCardBack(m.seat(), "star-chart");
        assertEquals("star-chart", room.view().seats().get(0).cardBack());
        assertNull(room.view().seats().get(1).cardBack(), "the AI chooses none");
        assertCode("bad_card_back", () -> room.setCardBack(m.seat(), "Star Chart"));
        assertCode("bad_card_back", () -> room.setCardBack(m.seat(), null));
        assertCode("bad_card_back", () -> room.setCardBack(m.seat(), "x".repeat(33)));
        assertEquals("star-chart", room.view().seats().get(0).cardBack());
    }

    @Test
    void backgroundIsShownToTheRoomAndOnlyItsShapeIsChecked() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "ai", null, null, null, null);
        Room room = m.room();
        assertNull(room.view().seats().get(0).background());
        room.setBackground(m.seat(), "woodblock", "large");
        assertEquals(
                new SeatBackground("woodblock", "large"),
                room.view().seats().get(0).background());
        assertNull(room.view().seats().get(1).background(), "the AI chooses none");
        assertCode("bad_background", () -> room.setBackground(m.seat(), "Wood Block", "large"));
        assertCode("bad_background", () -> room.setBackground(m.seat(), "woodblock", null));
        assertEquals(
                new SeatBackground("woodblock", "large"),
                room.view().seats().get(0).background());
    }

    @Test
    void constructedRoomNeedsSixtyCards() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "human", null, null, null, null);
        Room room = m.room();
        ServerMessage.DeckResult small = room.setDeck(m.seat(), "17 Mountain\n23 Raging Goblin");
        assertFalse(small.ok());
        assertTrue(small.text().contains("at least 60"), small.text());
        assertTrue(room.setDeck(m.seat(), "30 Mountain\n30 Raging Goblin").ok(), "copies are not limited");
    }

    @Test
    void commanderRoomTakesOnlyDecksThatPassForgesCommanderCheck() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "human", null, null, "commander", null);
        Room room = m.room();
        assertEquals("commander", room.view().mode());

        ServerMessage.DeckResult constructed = room.setDeck(m.seat(), DECK);
        assertFalse(constructed.ok());
        assertTrue(constructed.text().contains("Commander section"), constructed.text());

        // Forge's verdict: the singleton rule (only basic lands may repeat) and the deck size.
        ServerMessage.DeckResult copies =
                room.setDeck(m.seat(), "95 Mountain\n4 Lightning Bolt\nCommander\n1 Krenko, Mob Boss");
        assertFalse(copies.ok(), copies.toString());
        ServerMessage.DeckResult small = room.setDeck(m.seat(), "59 Mountain\nCommander\n1 Krenko, Mob Boss");
        assertFalse(small.ok(), small.toString());

        ServerMessage.DeckResult krenko = room.setDeck(m.seat(), "99 Mountain\nCommander\n1 Krenko, Mob Boss");
        assertTrue(krenko.ok(), krenko.toString());
        assertEquals(100, krenko.cardCount());
        // Phase 075: the room sees the bracket of the deck, and only in Commander.
        assertEquals(1, room.view().seats().get(0).bracket());
        assertNull(room.view().seats().get(1).bracket());
        assertNull(r.create("Pat", "ai", null, null, null, null)
                .room()
                .view()
                .seats()
                .get(1)
                .bracket());

        assertEquals(
                "constructed",
                r.create("Kim", "human", null, null, null, null).room().view().mode());
        // No AI deck in a Commander room: one of Forge's commander precons.
        assertEquals(
                "commander",
                r.create("Lee", "ai", null, null, "commander", null)
                        .room()
                        .view()
                        .mode());
    }

    @Test
    void brawlRoomTakesOnlyDecksThatPassForgesBrawlCheck() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership m = r.create("Alex", "human", null, null, "brawl", null);
        Room room = m.room();
        assertEquals("brawl", room.view().mode());

        ServerMessage.DeckResult constructed = room.setDeck(m.seat(), DECK);
        assertFalse(constructed.ok());
        assertTrue(constructed.text().contains("Commander section"), constructed.text());

        // Legal in Commander, but Goblin Guide is not in Forge's Brawl card pool.
        String goblinGuide = "98 Mountain\n1 Goblin Guide\nCommander\n1 Krenko, Tin Street Kingpin";
        ServerMessage.DeckResult notInPool = room.setDeck(m.seat(), goblinGuide);
        assertFalse(notInPool.ok(), notInPool.toString());
        assertTrue(notInPool.text().contains("Goblin Guide"), notInPool.text());

        ServerMessage.DeckResult krenko =
                room.setDeck(m.seat(), "99 Mountain\nCommander\n1 Krenko, Tin Street Kingpin");
        assertTrue(krenko.ok(), krenko.toString());
        assertEquals(100, krenko.cardCount());

        // No AI deck in a Brawl room: Forge builds one around a random Brawl commander.
        assertEquals(
                "brawl",
                r.create("Lee", "ai", null, null, "brawl", null).room().view().mode());
    }

    @Test
    void oathbreakerAndTinyLeadersRoomsTakeOnlyDecksThatPassForgesCheck() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership ob = r.create("Alex", "human", null, null, "oathbreaker", null);
        Room oathbreaker = ob.room();
        assertEquals("oathbreaker", oathbreaker.view().mode());
        ServerMessage.DeckResult noSpell =
                oathbreaker.setDeck(ob.seat(), "59 Mountain\nCommander\n1 Chandra, Torch of Defiance");
        assertFalse(noSpell.ok());
        assertTrue(noSpell.text().contains("signature spell"), noSpell.text());
        ServerMessage.DeckResult chandra = oathbreaker.setDeck(
                ob.seat(), "58 Mountain\nCommander\n1 Chandra, Torch of Defiance\nSignature Spell\n1 Lightning Bolt");
        assertTrue(chandra.ok(), chandra.toString());
        assertEquals(60, chandra.cardCount());

        RoomRegistry.Membership tl = r.create("Sam", "human", null, null, "tinyLeaders", null);
        Room tiny = tl.room();
        assertEquals("tinyLeaders", tiny.view().mode());
        assertFalse(tiny.setDeck(tl.seat(), "99 Mountain\nCommander\n1 Krenko, Tin Street Kingpin")
                .ok());
        ServerMessage.DeckResult krenko =
                tiny.setDeck(tl.seat(), "49 Mountain\nCommander\n1 Krenko, Tin Street Kingpin");
        assertTrue(krenko.ok(), krenko.toString());
        assertEquals(50, krenko.cardCount());
        // A deck with a commander is still refused in Constructed.
        RoomRegistry.Membership kim = r.create("Kim", "human", null, null, "constructed", null);
        assertFalse(kim.room()
                .setDeck(kim.seat(), "49 Mountain\nCommander\n1 Krenko, Tin Street Kingpin")
                .ok());

        // No AI deck: Forge builds one around a random oathbreaker or tiny leader, and it passes Forge's check (create
        // refuses an AI deck that does not). Several times, since the commander is random.
        for (int i = 0; i < 5; i++) {
            assertEquals(
                    "oathbreaker",
                    r.create("Lee", "ai", null, null, "oathbreaker", null)
                            .room()
                            .view()
                            .mode());
            assertEquals(
                    "tinyLeaders",
                    r.create("Lee", "ai", null, null, "tinyLeaders", null)
                            .room()
                            .view()
                            .mode());
        }
    }

    @Test
    void cleanupRemovesIdleLobbiesAndLeftRooms() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership idle = r.create("A", "human", null, null, null, null);
        RoomRegistry.Membership left = r.create("B", "human", null, null, null, null);
        r.leave(left.room(), left.seat());

        r.cleanup(System.currentTimeMillis());
        assertEquals(1, r.roomCount(), "a lobby nobody sits in is removed at once");

        r.cleanup(System.currentTimeMillis() + 1801 * 1000L);
        assertEquals(0, r.roomCount(), "idle lobby removed after FT_ROOM_IDLE_TIMEOUT_SECONDS");
        assertCode("invalid_token", () -> r.resume(idle.token()));
    }

    @Test
    void multiplayerRoomsHaveTwoToFourSeatsInCommanderBrawlAndOathbreakerOnly() {
        RoomRegistry r = registry(20);
        assertCode("bad_seats", () -> r.create("A", "human", null, null, "commander", 5));
        assertCode("bad_seats", () -> r.create("A", "human", null, null, "commander", 1));
        assertCode("bad_seats", () -> r.create("A", "human", null, null, "constructed", 3));
        assertCode("bad_seats", () -> r.create("A", "human", null, null, "tinyLeaders", 3));
        assertEquals(0, r.roomCount());

        assertEquals(
                3,
                r.create("A", "human", null, null, "brawl", 3)
                        .room()
                        .view()
                        .seats()
                        .size());
        assertEquals(
                4,
                r.create("B", "human", null, null, "oathbreaker", 4)
                        .room()
                        .view()
                        .seats()
                        .size());
        assertEquals(
                2,
                r.create("C", "human", null, null, "commander", 2)
                        .room()
                        .view()
                        .seats()
                        .size());
    }

    @Test
    void againstTheAiEveryOtherSeatOfAFourSeatRoomIsAnAiWithItsOwnName() {
        RoomRegistry r = registry(20);
        Room room = r.create("Alex", "ai", null, null, "commander", 4).room();
        List<SeatState> seats = room.view().seats();
        assertEquals(4, seats.size());
        assertEquals("human", seats.get(0).kind());
        for (SeatState s : seats.subList(1, 4)) {
            assertEquals("ai", s.kind(), s.toString());
            assertTrue(s.ready() && s.deckOk(), s.toString());
        }
        assertEquals(4, seats.stream().map(SeatState::name).distinct().count(), seats.toString());
    }

    @Test
    void theHostFillsTheFreeSeatsWithTheAi() {
        RoomRegistry r = registry(20);
        RoomRegistry.Membership host = r.create("Alex", "human", null, null, "commander", 4);
        RoomRegistry.Membership kim = r.join(host.room().code, "Kim");
        assertCode("not_host", () -> r.fillWithAi(kim.room(), kim.seat()));

        r.fillWithAi(host.room(), host.seat());
        List<SeatState> seats = host.room().view().seats();
        assertEquals(
                List.of("human", "human", "ai", "ai"),
                seats.stream().map(SeatState::kind).toList());
        assertTrue(seats.get(2).ready() && seats.get(3).ready(), seats.toString());
        assertEquals("lobby", host.room().view().phase(), "the humans have not confirmed their decks yet");
        assertCode("no_free_seat", () -> r.fillWithAi(host.room(), host.seat()));
        assertCode("room_not_found", () -> r.join(host.room().code, "Lee"));
    }

    private static void assertCode(String code, Executable call) {
        RoomException e = assertThrows(RoomException.class, call);
        assertEquals(code, e.code());
    }
}
