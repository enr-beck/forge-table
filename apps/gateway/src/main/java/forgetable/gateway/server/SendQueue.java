package forgetable.gateway.server;

import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Queue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * The messages on their way to one browser. Whoever sends only puts the message in line; a thread of this connection
 * writes them to the network, one after the other. If the browser does not read (a phone fell asleep), only that thread
 * waits, not the game or the other players. What waits in line has a limit in bytes (FT_MAX_SEND_QUEUE_BYTES): beyond
 * it the connection is cut, and the browser connects again and gets the current state.
 *
 * ("synchronized" methods with wait() and notifyAll(): the writing thread sleeps in wait() until there is something to
 * do, and gives the lock back while it sleeps.)
 */
final class SendQueue {

    /** The connection itself. send, ping and close may wait for the network; cut must not. */
    interface Wire {
        void send(String text) throws Exception;

        void ping() throws Exception;

        void close(int statusCode, String reason) throws Exception;

        /** Ends the connection at once, without a goodbye; also ends a send that is waiting. */
        void cut();
    }

    /** How long the messages before a close may still take. After that the connection is cut. */
    private static final int CLOSE_SECONDS = 10;

    /** One thing to do, and how much of the limit it takes. */
    private record Item(Job job, int bytes) {}

    private interface Job {
        void run() throws Exception;
    }

    private final Wire wire;
    private final int maxBytes;
    private final ScheduledExecutorService timer;
    private final Thread writer;
    private final Queue<Item> items = new ArrayDeque<>();
    /** Bytes waiting in line, with the message being written. */
    private long bytes;
    /** The last item is in line (a close): nothing is accepted any more. */
    private boolean closing;
    /** The connection is gone: the writer stops. */
    private boolean stopped;

    /** timer: cuts the connection if a close takes too long. */
    SendQueue(Wire wire, int maxBytes, ScheduledExecutorService timer) {
        this.wire = wire;
        this.maxBytes = maxBytes;
        this.timer = timer;
        writer = new Thread(this::write, "ws-send");
        writer.setDaemon(true); // does not keep the program running
        writer.start();
    }

    /** Never waits. Does nothing once the connection is closing or closed. */
    void send(String text) {
        int size = text.getBytes(StandardCharsets.UTF_8).length;
        synchronized (this) {
            if (closing || stopped) {
                return;
            }
            // An empty line takes a message of any size; otherwise a huge state could never be delivered.
            if (bytes == 0 || bytes + size <= maxBytes) {
                add(new Item(() -> wire.send(text), size));
                return;
            }
        }
        System.err.println("A browser does not read its messages (FT_MAX_SEND_QUEUE_BYTES); closing its connection.");
        cut();
    }

    /** A sign of life for proxies on the way; not needed while messages are waiting. */
    synchronized void ping() {
        if (!closing && !stopped && bytes == 0 && items.isEmpty()) {
            add(new Item(wire::ping, 0));
        }
    }

    /** Closes the connection after everything that is in line, so a last error message still arrives. */
    void close(int statusCode, String reason) {
        synchronized (this) {
            if (closing || stopped) {
                return;
            }
            closing = true;
            add(new Item(() -> wire.close(statusCode, reason), 0));
        }
        try {
            timer.schedule(this::cut, CLOSE_SECONDS, TimeUnit.SECONDS);
        } catch (RejectedExecutionException e) {
            // the server is stopping and ends all connections anyway
        }
    }

    synchronized boolean isClosing() {
        return closing || stopped;
    }

    /** The connection is gone: forget what is in line and end the thread. */
    synchronized void stop() {
        stopped = true;
        items.clear();
        notifyAll();
    }

    private void cut() {
        synchronized (this) {
            if (stopped) {
                return;
            }
        }
        stop();
        wire.cut();
    }

    /** The caller holds the lock. */
    private void add(Item item) {
        items.add(item);
        bytes += item.bytes();
        notifyAll();
    }

    /** Next item, or null when the thread shall end. */
    private synchronized Item next() throws InterruptedException {
        while (items.isEmpty() && !stopped) {
            wait();
        }
        return stopped ? null : items.remove();
    }

    private void write() {
        try {
            for (Item item = next(); item != null; item = next()) {
                item.job().run();
                synchronized (this) {
                    bytes -= item.bytes();
                    if (closing && items.isEmpty()) {
                        return; // that was the close
                    }
                }
            }
        } catch (Exception e) {
            // Javalin (written in Kotlin) can throw a checked IOException here without declaring it. The connection
            // broke, or a message was lost: in both cases the browser has to connect again.
            cut();
        }
    }
}
