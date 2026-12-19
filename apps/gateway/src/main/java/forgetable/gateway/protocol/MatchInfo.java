package forgetable.gateway.protocol;

import java.util.List;

/**
 * Score of a match with several games (phase 012), sent with gameOver. game = number of games played,
 * scores = games won per player in seat order, over = the match is decided, winner = its winner (null while
 * not over, or when nobody won). Mirrors MatchInfo in messages.ts.
 */
public record MatchInfo(int game, int bestOf, List<MatchScore> scores, boolean over, String winner) {
}
