package forgetable.gateway.server;

import forgetable.gateway.Threads;
import java.util.concurrent.Semaphore;

/**
 * Runs each job on a thread of its own, but only a few at once. A Semaphore is a counter of free slots: tryAcquire
 * takes one if there is one, release gives it back.
 */
final class BackgroundJobs {

    private final String threadName;
    private final Semaphore slots;

    BackgroundJobs(String threadName, int maxAtOnce) {
        this.threadName = threadName;
        this.slots = new Semaphore(maxAtOnce);
    }

    /** Starts the job and returns at once; false (and nothing started) when all slots are taken. */
    boolean tryStart(Runnable job) {
        if (!slots.tryAcquire()) {
            return false;
        }
        Threads.daemon(threadName, () -> {
                    try {
                        job.run();
                    } finally {
                        slots.release();
                    }
                })
                .start();
        return true;
    }
}
