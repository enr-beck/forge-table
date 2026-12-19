package forgetable.gateway.protocol;

/**
 * One seat of a draft as everyone sees it: counts only, never cards. kind "human" or "ai"; name null =
 * free human seat. opponent = seat this player wants to play (building phase). Mirrors DraftSeatState in messages.ts.
 */
public record DraftSeatState(
        int seat,
        String kind,
        String name,
        boolean connected,
        boolean auto,
        int picks,
        boolean picking,
        boolean deckOk,
        Integer opponent) {}
