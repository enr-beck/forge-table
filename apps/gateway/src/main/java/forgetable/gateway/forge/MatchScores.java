package forgetable.gateway.forge;

import forge.LobbyPlayer;
import forge.game.GameOutcome;
import forge.game.Match;
import forge.game.player.RegisteredPlayer;
import forgetable.gateway.protocol.MatchInfo;
import forgetable.gateway.protocol.MatchScore;
import java.util.ArrayList;
import java.util.List;

/**
 * The score of a Forge match with several games (phase 012), read from Forge's own Match: who won which
 * game is Forge's GameOutcome, whether the match is decided is Match.isMatchOver. Only counting here.
 */
public final class MatchScores {

    private MatchScores() {}

    /** Games won by each player of the match, in Forge's player order (draws count for nobody). */
    public static int[] wins(Match match) {
        List<RegisteredPlayer> players = match.getPlayers();
        int[] wins = new int[players.size()];
        for (GameOutcome outcome : match.getOutcomes()) {
            LobbyPlayer winner = outcome.getWinningLobbyPlayer();
            for (int i = 0; i < players.size(); i++) {
                if (winner != null && players.get(i).getPlayer().equals(winner)) {
                    wins[i]++;
                }
            }
        }
        return wins;
    }

    /** Games won by the player with this name; 0 if there is none. */
    public static int winsOf(Match match, String name) {
        int[] wins = wins(match);
        List<RegisteredPlayer> players = match.getPlayers();
        for (int i = 0; i < players.size(); i++) {
            if (players.get(i).getPlayer().getName().equals(name)) {
                return wins[i];
            }
        }
        return 0;
    }

    /** The score for gameOver, or null for a single game (nothing to tell beyond the winner). */
    public static MatchInfo info(Match match) {
        if (match == null || match.getRules().getGamesPerMatch() <= 1) {
            return null;
        }
        int[] wins = wins(match);
        List<MatchScore> scores = new ArrayList<>();
        for (int i = 0; i < wins.length; i++) {
            scores.add(new MatchScore(match.getPlayers().get(i).getPlayer().getName(), wins[i]));
        }
        boolean over = match.isMatchOver();
        RegisteredPlayer winner = over ? match.getWinner() : null;
        return new MatchInfo(
                match.getOutcomes().size(),
                match.getRules().getGamesPerMatch(),
                scores,
                over,
                winner == null ? null : winner.getPlayer().getName());
    }
}
