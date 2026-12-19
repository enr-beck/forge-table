package forgetable.gateway.protocol;

import java.util.List;

/**
 * One step of a replayed draft: the pack in front of every seat before anyone picked. round and pick
 * are 1-based (pack number, pick within it). packs has one entry per seat, in seat order.
 * Mirrors DraftReplayStep in messages.ts.
 */
public record DraftReplayStep(int step, int round, int pick, List<DraftReplaySeatPack> packs) {}
