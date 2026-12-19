package forgetable.gateway.protocol;

/**
 * A finished match of a draft or sealed pod (phase 012): the two seats, the games each won, and the
 * seat that won the match (null = nobody, e.g. both left). Mirrors MatchResult in messages.ts.
 */
public record MatchResult(int seatA, int seatB, int winsA, int winsB, Integer winner) {
}
