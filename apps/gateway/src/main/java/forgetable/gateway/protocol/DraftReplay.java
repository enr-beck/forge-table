package forgetable.gateway.protocol;

import java.util.List;

/**
 * A pick log replayed by Forge (phase 015), for paging through in the browser. Every distinct card
 * is listed once in cards; packs refer to it by index. picks = the picks as Forge replayed them
 * (step order, within a step by seat). firstDifference = index of the first pick of the uploaded log
 * that the replay did not reproduce (another Forge version?), null = identical. sets = the set of each
 * pack round (phase 052); setCode/setName = the first one;
 * for a cube sets is empty, setCode "" and setName the cube's name.
 * Mirrors DraftReplay in messages.ts.
 */
public record DraftReplay(
        String setCode,
        String setName,
        String seed,
        List<DraftLogSeat> seats,
        List<DraftCard> cards,
        List<DraftReplayStep> steps,
        List<DraftPick> picks,
        Integer firstDifference,
        List<DraftSet> sets) {}
