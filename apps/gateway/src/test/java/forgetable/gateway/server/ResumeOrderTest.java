package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.PlayerState;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.server.DraftPodTest.FakeBrowser;
import forgetable.gateway.server.DraftPodTest.Player;
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadInfo;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * A browser comes back while the game goes on: it first gets everything as it stands, then what is new, never the other
 * way round. The tests stop the "as it stands" part in the middle of a message and let the game send something newer.
 */
class ResumeOrderTest {

    private static final Path BOARD = Path.of("src/test/resources/scenarios/ability-choice.txt");

    @ParameterizedTest
    @ValueSource(classes = {ServerMessage.State.class, ServerMessage.Prompt.class, ServerMessage.Buttons.class})
    void theGameGoesOnDuringTheReconnect(Class<? extends ServerMessage> stopAt) throws Exception {
        try (FakeTable table = new FakeTable(120, BOARD)) {
            Player[] p = startedGame(table);
            p[0].send(new ClientMessage.Action(new ClientAction.Ok()));
            awaitPriority(table, p[1]);
            p[0].session().onClose();

            // Player 2 passes too: the game goes on to the next step.
            StoppingBrowser browser =
                    new StoppingBrowser(stopAt, () -> p[1].send(new ClientMessage.Action(new ClientAction.Ok())));
            table.connect(browser)
                    .send(new ClientMessage.Resume(FakeTable.joined(p[0]).token()));
            browser.assertNothingOvertook();
        }
    }

    /** The question is cancelled (another player ended the game, or no answer in time) while it is sent again. */
    @Test
    void aQuestionThatIsOverDoesNotComeBack() throws Exception {
        try (FakeTable table = new FakeTable(120, BOARD)) {
            Player[] p = startedGame(table);
            openMenu(table, p[0]);
            p[0].session().onClose();

            Seat seat = table.seatOf(p[0]);
            StoppingBrowser browser = new StoppingBrowser(
                    ServerMessage.Request.class, () -> new Thread(seat::cancelOpenRequests, "cancel").start());
            table.connect(browser)
                    .send(new ClientMessage.Resume(FakeTable.joined(p[0]).token()));
            browser.assertNothingOvertook();
            FakeTable.await("the question is closed", () -> browser.last(ServerMessage.RequestCancelled.class) != null);
        }
    }

    @Test
    void aSpectatorComesInWhileTheGameGoesOn() throws Exception {
        try (FakeTable table = new FakeTable(120, BOARD)) {
            Player[] p = startedGame(table);
            StoppingBrowser browser = new StoppingBrowser(
                    ServerMessage.State.class, () -> p[0].send(new ClientMessage.Action(new ClientAction.Ok())));
            table.connect(browser)
                    .send(new ClientMessage.WatchRoom(FakeTable.joined(p[0]).roomCode(), "Watcher"));
            browser.assertNothingOvertook();
        }
    }

    /** Forge is busy, and a question of another click is open: coming back waits for neither. */
    @Test
    void theReconnectDoesNotWaitForForge() throws Exception {
        try (FakeTable table = new FakeTable(120, BOARD)) {
            Player[] p = startedGame(table);
            openMenu(table, p[0]);
            CountDownLatch busy = new CountDownLatch(1);
            CountDownLatch done = new CountDownLatch(1);
            Thread forge = new Thread(
                    () -> table.roomOf(p[0]).inputGate().runWithoutWaiting(() -> {
                        busy.countDown();
                        awaitQuietly(done);
                    }),
                    "busy");
            forge.start();
            busy.await();
            p[0].session().onClose();
            Player again = table.connect();
            assertTimeoutPreemptively(
                    FakeTable.SOON,
                    () -> again.send(
                            new ClientMessage.Resume(FakeTable.joined(p[0]).token())));
            assertEquals(1, again.browser().all(ServerMessage.Request.class).size());
            done.countDown();
            forge.join();
        }
    }

    /** Two people on the prepared board; the first one has priority. */
    private static Player[] startedGame(FakeTable table) throws Exception {
        Player[] p = table.room(null, 2);
        FakeTable.start(p, FakeTable.DECK);
        awaitPriority(table, p[0]);
        return p;
    }

    private static void awaitPriority(FakeTable table, Player player) throws Exception {
        FakeTable.await("a prompt", () -> {
            Seat seat = table.seatOf(player);
            try {
                return seat.runningGame() != null
                        && seat.settledPrompt().get() instanceof forge.gamemodes.match.input.InputPassPriority;
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
    }

    /** A click on Forgotten Cave: Forge asks whether to play or to cycle it. */
    private static void openMenu(FakeTable table, Player player) throws Exception {
        ServerMessage.State state = player.browser().last(ServerMessage.State.class);
        CardState cave = state.state().players().stream()
                .map(PlayerState::hand)
                .filter(hand -> hand != null && !hand.isEmpty())
                .findFirst()
                .orElseThrow()
                .get(0);
        player.send(new ClientMessage.Action(new ClientAction.SelectCard(cave.id())));
        FakeTable.await("the menu", () -> player.browser().last(ServerMessage.Request.class) != null);
    }

    private static void awaitQuietly(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Stops the test's own thread, which brings the browser up to date, at the first message of a kind: made, but not
     * yet received. It goes on once the game's newer message has overtaken it, or cannot, because it waits for a lock of
     * this thread.
     */
    private static final class StoppingBrowser extends FakeBrowser {

        private record Received(ServerMessage message, boolean byTheGame) {}

        private final Class<? extends ServerMessage> stopAt;
        private final Runnable newer;
        private final Thread own = Thread.currentThread();
        private final List<Received> sinceStop = new ArrayList<>();
        private volatile boolean stopped;

        StoppingBrowser(Class<? extends ServerMessage> stopAt, Runnable newer) {
            this.stopAt = stopAt;
            this.newer = newer;
        }

        @Override
        public void send(ServerMessage message) {
            boolean byTheGame = Thread.currentThread() != own;
            if (!byTheGame && !stopped && stopAt.isInstance(message)) {
                stopped = true;
                newer.run();
                try {
                    FakeTable.await("a newer message", () -> overtaken() || somebodyWaitsForThisThread());
                } catch (InterruptedException e) {
                    throw new IllegalStateException(e);
                }
            }
            synchronized (sinceStop) {
                if (stopped) {
                    sinceStop.add(new Received(message, byTheGame));
                }
            }
            super.send(message);
        }

        private boolean overtaken() {
            synchronized (sinceStop) {
                return !sinceStop.isEmpty();
            }
        }

        /** Asks Java's own monitoring (ThreadMXBean) who is blocked on a lock that the current thread holds. */
        private static boolean somebodyWaitsForThisThread() {
            long me = Thread.currentThread().getId();
            for (ThreadInfo info : ManagementFactory.getThreadMXBean().dumpAllThreads(false, false)) {
                if (info.getLockOwnerId() == me) {
                    return true;
                }
            }
            return false;
        }

        /** After the reconnect: its messages came in one piece, and then the game's. */
        void assertNothingOvertook() throws InterruptedException {
            assertTrue(stopped, "the reconnect sent no " + stopAt.getSimpleName());
            FakeTable.await("the game's message", () -> {
                synchronized (sinceStop) {
                    return sinceStop.stream().anyMatch(Received::byTheGame);
                }
            });
            List<String> late = new ArrayList<>();
            synchronized (sinceStop) {
                boolean gameSpoke = false;
                for (Received r : sinceStop) {
                    gameSpoke |= r.byTheGame();
                    if (gameSpoke && !r.byTheGame()) {
                        late.add(r.message().getClass().getSimpleName());
                    }
                }
            }
            assertEquals(List.of(), late, "older messages after newer ones");
        }
    }
}
