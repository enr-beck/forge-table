package forgetable.gateway.protocol;

/**
 * One seat of a room as the lobby shows it. Mirrors SeatState in messages.ts.
 * kind is "human" or "ai"; name null = seat still free. cardBack (phase 045): the design the player chose, null = none.
 * background (phase 047): the table background the player chose, null = none.
 * bracket (phase 075): the lowest Commander bracket Forge finds fitting for the player's deck; null outside Commander and
 * without a deck.
 */
public record SeatState(
        int seat,
        String kind,
        String name,
        boolean ready,
        boolean connected,
        boolean deckOk,
        String cardBack,
        SeatBackground background,
        Integer bracket) {}
