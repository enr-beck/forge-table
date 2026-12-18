package forgetable.gateway.protocol;

/**
 * One seat of a room as the lobby shows it. Mirrors SeatState in messages.ts.
 * kind is "human" or "ai"; name null = seat still free.
 */
public record SeatState(int seat, String kind, String name, boolean ready, boolean connected, boolean deckOk) {
}
