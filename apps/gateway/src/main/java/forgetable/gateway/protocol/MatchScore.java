package forgetable.gateway.protocol;

/** Games one player has won in the current match. Mirrors MatchScore in messages.ts. */
public record MatchScore(String name, int wins) {
}
