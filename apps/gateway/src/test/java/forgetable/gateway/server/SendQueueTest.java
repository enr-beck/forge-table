package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/** The queue of one connection, with a connection made up by the test: it can stall and break on demand. */
class SendQueueTest {

    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();
    private final FakeWire wire = new FakeWire();
    private final SendQueue queue = new SendQueue(wire, 10, timer);

    @AfterEach
    void noThreadIsLeft() throws Exception {
        timer.shutdownNow();
        wire.goOn.countDown();
        FakeTable.await("the queue's thread has ended", () -> wire.writer == null || !wire.writer.isAlive());
    }

    @Test
    void aFullQueueCutsTheConnection() throws Exception {
        queue.send("one");
        wire.stalled.await();
        queue.send("two");
        queue.send("ööö"); // six bytes: 3 + 3 + 6 would be over the limit of 10
        assertTrue(wire.isCut, "the limit counts bytes, not letters");
        assertTrue(queue.isClosing());
    }

    @Test
    void theLastMessageArrivesBeforeTheClose() throws Exception {
        queue.send("one");
        wire.stalled.await();
        queue.send("two");
        queue.send("bye");
        queue.close(1008, "enough");
        queue.send("no");
        wire.goOn.countDown();
        FakeTable.await("the close", () -> wire.log.contains("close 1008"));
        assertEquals(List.of("one", "two", "bye", "close 1008"), wire.log);
        assertFalse(wire.isCut);
    }

    @Test
    void aSingleMessageMayBeLargerThanTheLimit() throws Exception {
        wire.goOn.countDown();
        queue.send("larger than the limit");
        FakeTable.await("the message", () -> wire.log.contains("larger than the limit"));
        assertFalse(wire.isCut);
        queue.stop();
    }

    @Test
    void aBrokenConnectionEndsTheQueue() throws Exception {
        wire.broken = true;
        wire.goOn.countDown();
        queue.send("one");
        FakeTable.await("the end", () -> wire.isCut);
    }

    @Test
    void aPingGoesOutOnlyWhenNothingElseDoes() throws Exception {
        queue.send("one");
        wire.stalled.await();
        queue.ping();
        wire.goOn.countDown();
        FakeTable.await("a ping", () -> {
            queue.ping();
            return wire.log.contains("ping");
        });
        assertEquals("one", wire.log.get(0));
        queue.stop();
    }

    /** Stalls in the first send until goOn, or until it is cut. */
    private static final class FakeWire implements SendQueue.Wire {
        final List<String> log = new CopyOnWriteArrayList<>();
        final CountDownLatch stalled = new CountDownLatch(1);
        final CountDownLatch goOn = new CountDownLatch(1);
        volatile Thread writer;
        volatile boolean broken;
        volatile boolean isCut;

        @Override
        public void send(String text) throws Exception {
            writer = Thread.currentThread();
            stalled.countDown();
            goOn.await();
            if (broken || isCut) {
                throw new java.io.IOException("connection lost");
            }
            log.add(text);
        }

        @Override
        public void ping() {
            log.add("ping");
        }

        @Override
        public void close(int statusCode, String reason) {
            log.add("close " + statusCode);
        }

        @Override
        public void cut() {
            isCut = true;
            goOn.countDown();
        }
    }
}
