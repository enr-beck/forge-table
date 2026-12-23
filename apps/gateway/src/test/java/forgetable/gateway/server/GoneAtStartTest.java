package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.GameType;
import forge.game.player.PlayerView;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.PlayerState;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.server.DraftPodTest.Player;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * Players who leave or lose the connection between "everybody is ready" and the running game. Forge has nothing to
 * concede yet at that moment, and the game used to wait for them for ever. Room.beforeStart holds the start there.
 */
class GoneAtStartTest {

    private static final Path TWO = Path.of("src/test/resources/scenarios/ability-choice.txt");
    /** Nothing on the table: Forge would show the others the face-down cards of a player who is out, and wait for them. */
    private static final String FOUR = IntStream.range(0, 4)
            .mapToObj(i -> "p%dlife=40\np%dlibrary=Island;Island;Island;Island;Island\n".formatted(i, i))
            .collect(Collectors.joining("", "activeplayer=p0\nactivephase=MAIN1\nturn=4\n", ""));

    private static final String KRENKO = "99 Mountain\nCommander\n1 Krenko, Mob Boss";

    @Test
    void aLostConnectionIsConcededAfterTheGracePeriod() throws Exception {
        try (FakeTable table = new FakeTable(1, TWO)) {
            Player[] p = table.room(null, 2);
            duringTheStart(table, p, FakeTable.DECK, () -> p[1].session().onClose());
            assertWinner(p[0], "Player 1");
        }
    }

    @Test
    void whoComesBackInTimePlaysOn() throws Exception {
        try (FakeTable table = new FakeTable(120, TWO)) {
            Player[] p = table.room(null, 2);
            Player again = table.connect();
            duringTheStart(table, p, FakeTable.DECK, () -> {
                p[1].session().onClose();
                again.send(new ClientMessage.Resume(FakeTable.joined(p[1]).token()));
            });
            FakeTable.await("the game", () -> again.browser().last(ServerMessage.State.class) != null);
            assertNull(table.seatOf(p[1]).graceTimer);
        }
    }

    @Test
    void aPlayerWhoLeftLoses() throws Exception {
        try (FakeTable table = new FakeTable(120, TWO)) {
            Player[] p = table.room(null, 2);
            duringTheStart(table, p, FakeTable.DECK, () -> p[1].send(new ClientMessage.LeaveRoom()));
            assertWinner(p[0], "Player 1");
        }
    }

    /** In a match of several games nobody waits for the next one either. */
    @Test
    void aPlayerWhoLeftLosesTheWholeMatch() throws Exception {
        try (FakeTable table = new FakeTable(120, TWO)) {
            Player[] p = table.room(null, 2);
            CompletableFuture<Integer> winner = new CompletableFuture<>();
            table.roomOf(p[0]).configureMatch(GameType.Constructed, 3, (wins0, wins1, seat) -> winner.complete(seat));
            duringTheStart(table, p, FakeTable.DECK, () -> p[1].send(new ClientMessage.LeaveRoom()));
            FakeTable.await("the result", winner::isDone);
            assertEquals(0, winner.get());
            FakeTable.await(
                    "the room ends",
                    () -> "finished"
                            .equals(p[0].browser()
                                    .last(ServerMessage.Room.class)
                                    .phase()));
        }
    }

    /** Four players: one leaves, one loses the connection, the other two play on. */
    @Test
    void withFourPlayersTheOthersPlayOn(@TempDir Path dir) throws Exception {
        try (FakeTable table = new FakeTable(1, Files.writeString(dir.resolve("four.txt"), FOUR))) {
            Player[] p = table.room("commander", 4);
            duringTheStart(table, p, KRENKO, () -> {
                p[1].send(new ClientMessage.LeaveRoom());
                p[2].session().onClose();
            });
            Seat first = table.seatOf(p[0]);
            FakeTable.await(
                    "Forge has players 2 and 3 out",
                    () -> first.gui() != null
                            && first.gui().getGameView() != null
                            && first.gui().getGameView().getPlayers().stream()
                                            .filter(PlayerView::getHasLost)
                                            .count()
                                    == 2);
            // Player 1 passes: the next one asked is player 4.
            p[0].send(new ClientMessage.Action(new ClientAction.Ok()));
            FakeTable.await("player 4 is asked", () -> p[3].browser().last(ServerMessage.Prompt.class) != null);
            FakeTable.await("everybody sees who is out", () -> out(p[0]).equals(Set.of("Player 2", "Player 3")));
            assertNull(p[0].browser().last(ServerMessage.GameOver.class), "the game goes on");
        }
    }

    /** Everybody is ready; while the start waits, this happens; then Forge sets up the game. */
    private static void duringTheStart(FakeTable table, Player[] players, String deck, Runnable event)
            throws Exception {
        // A CompletableFuture is a value that comes later; join() waits for it.
        CompletableFuture<Void> reached = new CompletableFuture<>();
        CompletableFuture<Void> goOn = new CompletableFuture<>();
        table.roomOf(players[0]).beforeStart = () -> {
            reached.complete(null);
            goOn.join();
        };
        FakeTable.start(players, deck);
        FakeTable.await("the start", reached::isDone);
        event.run();
        goOn.complete(null);
    }

    private static void assertWinner(Player player, String name) throws Exception {
        FakeTable.await("the game ends", () -> player.browser().last(ServerMessage.GameOver.class) != null);
        assertEquals(name, player.browser().last(ServerMessage.GameOver.class).winner());
        assertTrue(player.browser().all(ServerMessage.ProtocolError.class).isEmpty());
    }

    private static Set<String> out(Player player) {
        ServerMessage.State state = player.browser().last(ServerMessage.State.class);
        return state == null
                ? Set.of()
                : state.state().players().stream()
                        .filter(PlayerState::out)
                        .map(PlayerState::name)
                        .collect(Collectors.toSet());
    }
}
