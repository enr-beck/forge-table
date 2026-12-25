package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;

import forgetable.gateway.protocol.MatchResult;
import forgetable.gateway.protocol.Standing;
import java.util.List;
import org.junit.jupiter.api.Test;

class PodStandingsTest {

    /** Same match wins and losses: more games won than lost comes first, then the lower seat. */
    @Test
    void ordersByMatchesThenGamesThenSeat() {
        List<MatchResult> results = List.of(
                new MatchResult(0, 1, 2, 1, 0), // seat 0 wins 2:1
                new MatchResult(2, 3, 2, 0, 2)); // seat 2 wins 2:0
        assertEquals(
                List.of(
                        new Standing(2, 1, 0, 2, 0),
                        new Standing(0, 1, 0, 2, 1),
                        new Standing(4, 0, 0, 0, 0),
                        new Standing(1, 0, 1, 1, 2),
                        new Standing(3, 0, 1, 0, 2)),
                PodStandings.of(results, 5));
    }

    @Test
    void aDrawnMatchCountsOnlyItsGames() {
        assertEquals(
                List.of(new Standing(0, 0, 0, 1, 1), new Standing(1, 0, 0, 1, 1)),
                PodStandings.of(List.of(new MatchResult(0, 1, 1, 1, null)), 2));
    }
}
