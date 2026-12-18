package forgetable.gateway.protocol;

/** One seat of a pick log: kind "human" or "ai". Mirrors DraftLogSeat in messages.ts. */
public record DraftLogSeat(int seat, String kind, String name) {
}
