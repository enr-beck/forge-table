package forgetable.gateway.protocol;

import java.util.List;

/**
 * Everything needed to replay a draft exactly: set, seed (16 hex digits), seats and every pick in
 * order. Within one step the picks are sorted by seat, so the log does not depend on who clicked
 * first. format = version of this layout (1). Mirrors DraftLog in messages.ts.
 */
public record DraftLog(int format, String setCode, String seed, List<DraftLogSeat> seats, List<DraftPick> picks) {

    public static final int FORMAT = 1;
}
