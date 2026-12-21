package forgetable.gateway.server;

/**
 * Somebody watching a room (phase 051): a name the players see and the browser connection. A spectator has no seat
 * and no token; after a lost connection they simply watch again with the room code.
 */
final class Spectator {
    final String name;
    final Session connection;

    Spectator(String name, Session connection) {
        this.name = name;
        this.connection = connection;
    }
}
