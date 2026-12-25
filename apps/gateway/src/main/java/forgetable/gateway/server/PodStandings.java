package forgetable.gateway.server;

import forgetable.gateway.protocol.MatchResult;
import forgetable.gateway.protocol.Standing;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** The table of a draft or sealed pod (phase 012). Counting only. */
final class PodStandings {

    private PodStandings() {}

    /**
     * Matches and games won and lost per seat, best first (match wins, then fewer match losses, then games won minus
     * games lost, then seat).
     */
    static List<Standing> of(List<MatchResult> results, int seats) {
        int[] matchWins = new int[seats];
        int[] matchLosses = new int[seats];
        int[] gameWins = new int[seats];
        int[] gameLosses = new int[seats];
        for (MatchResult r : results) {
            gameWins[r.seatA()] += r.winsA();
            gameLosses[r.seatA()] += r.winsB();
            gameWins[r.seatB()] += r.winsB();
            gameLosses[r.seatB()] += r.winsA();
            if (r.winner() != null) {
                int loser = r.winner() == r.seatA() ? r.seatB() : r.seatA();
                matchWins[r.winner()]++;
                matchLosses[loser]++;
            }
        }
        List<Standing> rows = new ArrayList<>();
        for (int i = 0; i < seats; i++) {
            rows.add(new Standing(i, matchWins[i], matchLosses[i], gameWins[i], gameLosses[i]));
        }
        rows.sort(Comparator.comparingInt((Standing r) -> -r.matchWins())
                .thenComparingInt(Standing::matchLosses)
                .thenComparingInt(r -> -(r.gameWins() - r.gameLosses()))
                .thenComparingInt(Standing::seat));
        return rows;
    }
}
