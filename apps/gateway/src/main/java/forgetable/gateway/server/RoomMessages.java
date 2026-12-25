package forgetable.gateway.server;

import forgetable.gateway.forge.Puzzles;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;

/** Messages about rooms and the game in them, and the seat or the spectator's place of this connection. */
final class RoomMessages {

    private final Session session;
    private final RoomRegistry registry;

    private volatile Room room;
    private volatile Seat seat;
    /** Watching a room without a seat (phase 051): the room and how the room knows this connection. */
    private volatile Room watchedRoom;

    private volatile Spectator spectator;

    RoomMessages(Session session, RoomRegistry registry) {
        this.session = session;
        this.registry = registry;
    }

    /** False = not one of these messages. */
    boolean handle(ClientMessage message) {
        if (message instanceof ClientMessage.CreateRoom m) {
            requireNoSeat();
            enter(registry.create(m.playerName(), m.opponent(), m.aiDeck(), m.aiLevel(), m.mode(), m.seats()));
        } else if (message instanceof ClientMessage.StartPuzzle m) {
            requireNoSeat();
            enterAndStart(registry.startPuzzle(m.playerName(), m.puzzleId()));
        } else if (message instanceof ClientMessage.StartScenario m) {
            requireNoSeat();
            enterAndStart(registry.startScenario(m.playerName(), m.scenario()));
        } else if (message instanceof ClientMessage.GetPuzzles) {
            session.send(new ServerMessage.Puzzles(Puzzles.list()));
        } else if (message instanceof ClientMessage.GetScenarios) {
            session.send(new ServerMessage.Scenarios(registry.scenarios()));
        } else if (message instanceof ClientMessage.FillWithAi) {
            registry.fillWithAi(requireRoom(), requireSeat());
        } else if (message instanceof ClientMessage.JoinRoom m) {
            requireNoSeat();
            session.attempt(() -> enter(registry.join(m.code(), m.playerName())));
        } else if (message instanceof ClientMessage.WatchRoom m) {
            requireNoSeat();
            if (watchedRoom != null) {
                throw new RoomException("already_watching", "This connection already watches a room.");
            }
            session.attempt(() -> {
                // The room sends watching and the game first; the spectator must be known here before the next
                // message from this connection, which arrives on this same thread.
                watchedRoom = registry.watch(m.code(), m.playerName(), session, sp -> spectator = sp);
                if (session.isClosed()) {
                    stopWatching();
                }
            });
        } else if (message instanceof ClientMessage.Resume m) {
            requireNoSeat();
            session.attempt(() -> enter(registry.resume(m.token())));
        } else if (message instanceof ClientMessage.SetDeck m) {
            session.send(requireRoom().setDeck(requireSeat(), m.deck()));
        } else if (message instanceof ClientMessage.SetReady m) {
            Room r = requireRoom();
            if (r.setReady(requireSeat(), m.ready())) {
                r.startGameInBackground();
            }
        } else if (message instanceof ClientMessage.SetCardBack m) {
            requireRoom().setCardBack(requireSeat(), m.cardBack());
        } else if (message instanceof ClientMessage.SetBackground m) {
            requireRoom().setBackground(requireSeat(), m.style(), m.motif());
        } else if (message instanceof ClientMessage.LeaveRoom && watchedRoom != null) {
            stopWatching();
        } else if (message instanceof ClientMessage.LeaveRoom) {
            Room r = requireRoom();
            Seat s = requireSeat();
            room = null;
            seat = null;
            registry.leave(r, s);
        } else if (message instanceof ClientMessage.Action m) {
            requireSeat().act(m.action());
        } else if (message instanceof ClientMessage.Reply m) {
            requireSeat().onReply(m.requestId(), m.value());
        } else {
            return false;
        }
        return true;
    }

    /** A game against the AI that starts at once. */
    private void enterAndStart(RoomRegistry.Membership m) {
        enter(m);
        if (m.room().setReady(m.seat(), true)) {
            m.room().startGameInBackground();
        }
    }

    /** A drafted match starts (phase 010): a previous match of this connection is left (conceded) first. */
    void enterMatch(RoomRegistry.Membership m) {
        Room r = room;
        Seat s = seat;
        if (r != null && s != null) {
            room = null;
            seat = null;
            registry.leave(r, s);
        }
        enter(m);
    }

    private void enter(RoomRegistry.Membership m) {
        room = m.room();
        seat = m.seat();
        m.room().attach(m.seat(), session, m.token());
        if (session.isClosed()) {
            detachSeat(); // from now on the seat waits for a resume, as after any lost connection
        }
    }

    private void requireNoSeat() {
        if (watchedRoom != null) {
            throw new RoomException("already_watching", "This connection watches a room. Send leaveRoom first.");
        }
        if (seat != null) {
            throw new RoomException("already_in_room", "This connection already has a seat. Send leaveRoom first.");
        }
    }

    private Room requireRoom() {
        Room r = room;
        if (r == null) {
            throw new RoomException("no_room", "Create or join a room first.");
        }
        return r;
    }

    private Seat requireSeat() {
        Seat s = seat;
        if (s == null) {
            throw new RoomException("no_room", "Create or join a room first.");
        }
        return s;
    }

    void detachSeat() {
        Room r = room;
        Seat s = seat;
        if (r != null && s != null) {
            r.detach(s, session);
        }
        room = null;
        seat = null;
    }

    void stopWatching() {
        Room r = watchedRoom;
        Spectator sp = spectator;
        watchedRoom = null;
        spectator = null;
        if (r != null && sp != null) {
            r.unwatch(sp);
        }
    }

    /** The seat is gone (room removed, or opened in another window); nothing is watched either. */
    void forget() {
        room = null;
        seat = null;
        watchedRoom = null;
        spectator = null;
    }
}
