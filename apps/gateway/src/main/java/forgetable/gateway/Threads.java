package forgetable.gateway;

import java.util.concurrent.ThreadFactory;

/**
 * Named daemon threads. A daemon thread does not keep the program running when everything else has stopped; the name
 * shows in stack dumps.
 */
public final class Threads {

    private Threads() {}

    /** A new thread for the task; the caller starts it. */
    public static Thread daemon(String name, Runnable task) {
        Thread t = new Thread(task, name);
        t.setDaemon(true);
        return t;
    }

    /** For an ExecutorService, which runs submitted tasks on its own threads: a ThreadFactory makes those threads. */
    public static ThreadFactory daemons(String name) {
        return task -> daemon(name, task);
    }
}
