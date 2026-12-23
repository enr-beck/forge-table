package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.deck.CardPool;
import forge.deck.Deck;
import forge.game.GameType;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.server.DraftPodTest.Player;
import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;

/**
 * A game that cannot start ends its room. Before, the room said "playing" for ever: nobody could leave it properly, and
 * it counted against FT_MAX_ROOMS until the gateway was restarted.
 */
class FailedStartTest {

    private static final Path MISSING = Path.of("no-such-start-state.txt");
    private static final long LATER = 301_000L; // past FT_ROOM_FINISHED_TTL_SECONDS (300 in these tests)

    @Test
    void theRoomEndsAndIsRemoved() throws Exception {
        try (FakeTable table = new FakeTable(120, MISSING)) {
            Player[] p = table.room(null, 2);
            Player watcher = table.connect();
            watcher.send(new ClientMessage.WatchRoom(FakeTable.joined(p[0]).roomCode(), "Watcher"));
            for (Player player : p) {
                player.send(new ClientMessage.SetDeck(FakeTable.DECK));
                player.send(new ClientMessage.SetReady(true));
            }
            for (Player player : new Player[] {p[0], p[1], watcher}) {
                FakeTable.await(
                        "start_failed",
                        () -> "start_failed".equals(player.browser().lastErrorCode()));
                assertEquals(
                        "finished",
                        player.browser().last(ServerMessage.Room.class).phase());
            }
            String text = p[0].browser().last(ServerMessage.ProtocolError.class).text();
            assertFalse(text.contains("Exception"), text);

            p[0].send(new ClientMessage.Action(new ClientAction.Ok()));
            assertEquals("no_game", p[0].browser().lastErrorCode());
            p[0].send(new ClientMessage.LeaveRoom());
            assertEquals("no_game", p[0].browser().lastErrorCode(), "leaving works without an error");

            // Player 2 stays: the usual time for a finished room applies.
            table.registry.cleanup(System.currentTimeMillis());
            assertEquals(1, table.registry.roomCount());
            table.registry.cleanup(System.currentTimeMillis() + LATER);
            assertEquals(0, table.registry.roomCount());
            assertEquals("room_closed", p[1].browser().lastErrorCode());
        }
    }

    /**
     * An "Error" is not an "Exception" in Java, so catching exceptions misses it. By then the first seat's thread
     * exists already; it must end too.
     */
    @Test
    void anOutOfMemoryErrorEndsTheRoomAndItsThreads() throws Exception {
        try (FakeTable table = new FakeTable(120, null)) {
            Player[] p = table.room(null, 2);
            Room room = table.roomOf(p[0]);
            AtomicBoolean reported = new AtomicBoolean();
            room.configureMatch(GameType.Constructed, 1, (wins0, wins1, winner) -> reported.set(true));
            Deck broken = new Deck() {
                @Override
                public CardPool getMain() {
                    throw new OutOfMemoryError("made by the test");
                }
            };
            room.presetDeck(table.seatOf(p[0]), new Deck());
            table.seatOf(p[1]).deck = broken;
            table.seatOf(p[1]).ready = true;
            assertTrue(room.setReady(table.seatOf(p[0]), true));
            room.startGameInBackground();
            FakeTable.await(
                    "start_failed", () -> "start_failed".equals(p[0].browser().lastErrorCode()));
            FakeTable.await("the seats' threads end", () -> seatThreads(room.code) == 0);
            table.registry.cleanup(System.currentTimeMillis() + LATER);
            assertEquals(0, table.registry.roomCount());
            assertFalse(reported.get(), "a match nobody played has no result");
        }
    }

    @Test
    void aDraftedMatchLeadsBackToThePod() throws Exception {
        try (FakeTable table = new FakeTable(120, MISSING)) {
            Player alex = table.connect();
            alex.send(new ClientMessage.CreateDraft("Alex", "sealed", 1, null, "5EA1ED", 2));
            alex.send(new ClientMessage.StartDraft());
            alex.send(new ClientMessage.SuggestDeck());
            ServerMessage.SuggestedDeck deck = alex.browser().last(ServerMessage.SuggestedDeck.class);
            alex.send(new ClientMessage.SubmitDraftDeck(deck.main(), deck.lands()));
            assertTrue(alex.browser().last(ServerMessage.DeckResult.class).ok());

            // Twice: after the first failure the player is free for the next match.
            for (int i = 1; i <= 2; i++) {
                int failures = i;
                alex.send(new ClientMessage.ChooseOpponent(1));
                FakeTable.await("start_failed no. " + i, () -> failures(alex) == failures);
                alex.send(new ClientMessage.LeaveRoom());
                assertNull(otherError(alex));
            }
            assertTrue(alex.browser().last(ServerMessage.Draft.class).results().isEmpty());
            table.registry.cleanup(System.currentTimeMillis() + LATER);
            assertEquals(0, table.registry.roomCount());
            assertEquals(1, table.registry.draftCount());
        }
    }

    private static long failures(Player player) {
        return player.browser().all(ServerMessage.ProtocolError.class).stream()
                .filter(e -> "start_failed".equals(e.code()))
                .count();
    }

    private static String otherError(Player player) {
        return player.browser().all(ServerMessage.ProtocolError.class).stream()
                .map(ServerMessage.ProtocolError::code)
                .filter(code -> !"start_failed".equals(code))
                .findFirst()
                .orElse(null);
    }

    private static long seatThreads(String roomCode) {
        return Thread.getAllStackTraces().keySet().stream()
                .filter(t -> t.getName().startsWith("seat-actions-" + roomCode))
                .count();
    }
}
