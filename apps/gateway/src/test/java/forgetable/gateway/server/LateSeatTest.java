package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.server.DraftPodTest.Player;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * A connection closes while its message is still being handled: the close runs on a thread of its own and can be done
 * before the message takes its seat. The tests call both in that order. The seat must not count as connected then.
 */
class LateSeatTest {

    private static final Path BOARD = Path.of("src/test/resources/scenarios/ability-choice.txt");

    @Test
    void aSeatInTheLobbyIsFreeOfTheClosedConnection() {
        try (FakeTable table = new FakeTable(120, null)) {
            Player[] p = table.room(null, 1);
            String code = FakeTable.joined(p[0]).roomCode();
            Player late = table.connect();
            late.session().onClose();
            late.send(new ClientMessage.JoinRoom(code, "Late"));

            ServerMessage.Room room = p[0].browser().last(ServerMessage.Room.class);
            assertEquals("Late", room.seats().get(1).name());
            assertFalse(room.seats().get(1).connected());

            // The seat is still theirs: a new connection takes it back.
            Player again = table.connect();
            again.send(new ClientMessage.Resume(FakeTable.joined(late).token()));
            room = p[0].browser().last(ServerMessage.Room.class);
            assertTrue(room.seats().get(1).connected());
        }
    }

    /** During a game the time for coming back runs, and then Forge concedes for the player. */
    @Test
    void aResumedGameIsConcededAfterTheGracePeriod() throws Exception {
        try (FakeTable table = new FakeTable(1, BOARD)) {
            Player[] p = table.room(null, 2);
            FakeTable.start(p, FakeTable.DECK);
            FakeTable.await("the board", () -> p[1].browser().last(ServerMessage.State.class) != null);
            Player late = table.connect();
            late.session().onClose();
            late.send(new ClientMessage.Resume(FakeTable.joined(p[0]).token()));

            assertNull(table.seatOf(late).connection());
            FakeTable.await("the game ends", () -> p[1].browser().last(ServerMessage.GameOver.class) != null);
            assertEquals(
                    "Player 2",
                    p[1].browser().last(ServerMessage.GameOver.class).winner());
        }
    }

    @Test
    void aDraftSeatIsFreeOfTheClosedConnection() {
        try (FakeTable table = new FakeTable(120, null)) {
            Player host = table.connect();
            host.send(new ClientMessage.CreateDraft("Host", null, null, null, null, 4));
            Player late = table.connect();
            late.session().onClose();
            late.send(new ClientMessage.JoinDraft(
                    host.browser().last(ServerMessage.DraftJoined.class).code(), "Late"));

            ServerMessage.Draft draft = host.browser().last(ServerMessage.Draft.class);
            assertEquals("Late", draft.seats().get(1).name());
            assertFalse(draft.seats().get(1).connected());
        }
    }

    @Test
    void aSpectatorWhoIsGoneDoesNotTakeAPlace() {
        try (FakeTable table = new FakeTable(120, null)) {
            Player[] p = table.room(null, 1);
            Player late = table.connect();
            late.session().onClose();
            late.send(new ClientMessage.WatchRoom(FakeTable.joined(p[0]).roomCode(), "Late"));

            assertEquals(
                    List.of(), p[0].browser().last(ServerMessage.Room.class).spectators());
        }
    }
}
