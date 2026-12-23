package forgetable.gateway.server;

import forgetable.gateway.draft.DraftEngine;
import forgetable.gateway.draft.DraftReplayer;
import forgetable.gateway.draft.DraftSeeds;
import forgetable.gateway.draft.DraftSetList;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.ServerMessage;
import java.util.concurrent.Semaphore;
import java.util.function.Consumer;

/**
 * Replays uploaded pick logs (phase 015). Each replay runs on a thread of its own, so the connection
 * keeps answering pings; at most maxReplays run at once. A Semaphore is a counter of free slots:
 * tryAcquire takes one if there is one, release gives it back.
 */
final class DraftReplays {

    private final RoomRegistry registry;
    private final ImageRegistry images;
    private final Semaphore slots;

    DraftReplays(RoomRegistry registry, ImageRegistry images, int maxReplays) {
        this.registry = registry;
        this.images = images;
        this.slots = new Semaphore(maxReplays);
    }

    /**
     * Checks the log now (throws RoomException) and replays it in the background; send gets the
     * draftReplay message or an error.
     */
    private static String setNames(DraftLog log) {
        return log.setCodes() == null ? log.setCode() : String.join(", ", log.setCodes());
    }

    void start(DraftLog log, Consumer<ServerMessage> send) {
        String problem = DraftReplayer.problem(log);
        if (problem != null) {
            throw new RoomException("bad_log", problem);
        }
        DraftSetList sets = DraftSetList.fromLog(log);
        if (sets == null) {
            throw new RoomException(
                    "bad_set",
                    log.cube() != null
                            ? "Forge does not know every card of this cube."
                            : "Forge has no draftable set " + setNames(log) + ".");
        }
        if (registry.seedIsSecret(DraftSeeds.parse(log.seed()))) {
            throw new RoomException(
                    "replay_running",
                    "A draft or sealed event with this seed is still running. Replay it once it is over.");
        }
        if (!slots.tryAcquire()) {
            throw new RoomException("replay_busy", "Other replays are running. Try again in a moment.");
        }
        Thread t = new Thread(
                () -> {
                    try {
                        send.accept(new ServerMessage.DraftReplayMessage(DraftReplayer.replay(sets, log, images)));
                    } catch (DraftEngine.PickException e) {
                        send.accept(new ServerMessage.ProtocolError(
                                "replay_mismatch",
                                "The pick log does not fit this draft (" + e.getMessage()
                                        + ") Was it made with another Forge version?"));
                    } catch (RuntimeException e) {
                        send.accept(new ServerMessage.ProtocolError("replay_failed", String.valueOf(e.getMessage())));
                    } finally {
                        slots.release();
                    }
                },
                "draft-replay");
        t.setDaemon(true);
        t.start();
    }
}
