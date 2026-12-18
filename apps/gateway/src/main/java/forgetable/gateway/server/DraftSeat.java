package forgetable.gateway.server;

import forge.deck.Deck;

/**
 * One seat of a draft pod: a person (whose browser connection may come and go) or a Forge AI drafter.
 * Like Seat for games, the seat – not the connection – owns the place at the table, so a player keeps
 * their pool across a reconnect. Fields are only touched while holding the pod's lock.
 */
final class DraftSeat {

    final int index;
    /** Seat.HUMAN or Seat.AI; a free human seat becomes AI when the draft starts. */
    String kind = Seat.HUMAN;
    /** null = free seat. */
    String name;
    /** SHA-256 of the session token, hex; null for AI seats, free seats and players who left. */
    String tokenHash;
    /** The player left the draft for good; the AI picks for the seat. */
    boolean left;
    /** Deck built from the pool (building phase); for AI seats Forge's deck. */
    Deck deck;
    /** Seat this player wants to play against (building phase). */
    Integer opponent;

    private volatile Session connection;

    DraftSeat(int index) {
        this.index = index;
    }

    boolean isHuman() {
        return Seat.HUMAN.equals(kind);
    }

    boolean isTaken() {
        return name != null;
    }

    Session connection() {
        return connection;
    }

    void setConnection(Session session) {
        connection = session;
    }

    void send(forgetable.gateway.protocol.ServerMessage message) {
        Session c = connection;
        if (c != null) {
            c.send(message);
        }
    }
}
