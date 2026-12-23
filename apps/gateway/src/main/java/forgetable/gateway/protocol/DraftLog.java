package forgetable.gateway.protocol;

import java.util.List;

/**
 * Everything needed to replay a draft exactly: set, seed (16 hex digits), seats and every pick in
 * order. Within one step the picks are sorted by seat, so the log does not depend on who clicked
 * first. format = version of this layout (1). setCodes = the set of each pack round when they differ
 * (phase 052), null = setCode in every round (also in logs written before). cube = the cube drafted
 * instead of a set (setCode is "" then), null = none. Mirrors DraftLog in messages.ts.
 */
public record DraftLog(
        int format,
        String setCode,
        String seed,
        List<DraftLogSeat> seats,
        List<DraftPick> picks,
        List<String> setCodes,
        DraftLogCube cube) {

    public static final int FORMAT = 1;

    /** A log with the same set in every round. */
    public DraftLog(int format, String setCode, String seed, List<DraftLogSeat> seats, List<DraftPick> picks) {
        this(format, setCode, seed, seats, picks, null, null);
    }
}
