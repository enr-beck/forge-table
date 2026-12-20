package forgetable.gateway.sim;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * Ranking and deck-against-deck table of a tournament. The win rate counts only games somebody won; draws,
 * timeouts and errors have their own columns.
 */
final class TournamentReport {

    /** What one deck did. */
    private static final class Row {
        final String deck;
        String ai = "-";
        int wins;
        int losses;
        int draws;
        int timeouts;
        int errors;
        int firstWins;
        int firstGames;
        long turns;

        Row(String deck) {
            this.deck = deck;
        }

        int decided() {
            return wins + losses;
        }

        double rate() {
            return decided() == 0 ? 0 : (double) wins / decided();
        }
    }

    private final Map<String, Row> rows = new TreeMap<>();
    /** winner, then loser, then number of wins */
    private final Map<String, Map<String, Integer>> wins = new TreeMap<>();

    private final int games;
    private int decided;
    private int firstWins;
    private long millis;

    TournamentReport(Collection<String> decks, Collection<Tournament.Played> played) {
        decks.forEach(d -> {
            rows.put(d, new Row(d));
            wins.put(d, new TreeMap<>());
        });
        games = played.size();
        played.forEach(this::add);
    }

    private void add(Tournament.Played game) {
        millis += game.millis();
        for (String deck : List.of(game.deck1(), game.deck2())) {
            Row row = rows.get(deck);
            row.ai = deck.equals(game.deck1()) ? game.ai1() : game.ai2();
            switch (game.end()) {
                case "win" -> {
                    boolean won = deck.equals(game.winner());
                    boolean first = deck.equals(game.first());
                    row.wins += won ? 1 : 0;
                    row.losses += won ? 0 : 1;
                    row.firstGames += first ? 1 : 0;
                    row.firstWins += first && won ? 1 : 0;
                    row.turns += game.turn();
                }
                case "draw" -> row.draws++;
                case "timeout" -> row.timeouts++;
                default -> row.errors++;
            }
        }
        if (game.end().equals("win")) {
            decided++;
            firstWins += game.winner().equals(game.first()) ? 1 : 0;
            String loser = game.winner().equals(game.deck1()) ? game.deck2() : game.deck1();
            wins.get(game.winner()).merge(loser, 1, Integer::sum);
        }
    }

    private List<Row> ranking() {
        List<Row> sorted = new ArrayList<>(rows.values());
        sorted.sort(Comparator.comparingDouble(Row::rate).reversed().thenComparing(r -> r.deck));
        return sorted;
    }

    String markdown() {
        StringBuilder out = new StringBuilder("# AI tournament\n\n");
        out.append(String.format(
                Locale.ROOT,
                "%d games, %d with a winner; the deck with the first turn won %s of those. Average %.1f s per game.%n%n",
                games,
                decided,
                percent(firstWins, decided),
                games == 0 ? 0 : millis / 1000.0 / games));
        out.append("| # | Deck | AI | Win rate | 95% range | Won | Lost | Draws | Timeouts | Errors | Going first |"
                + " Going second | Turns |\n|--:|---|---|--:|---|--:|--:|--:|--:|--:|--:|--:|--:|\n");
        int place = 1;
        for (Row r : ranking()) {
            out.append(String.format(
                    Locale.ROOT,
                    "| %d | %s | %s | %s | %s | %d | %d | %d | %d | %d | %s | %s | %.1f |%n",
                    place++,
                    r.deck,
                    r.ai,
                    percent(r.wins, r.decided()),
                    range(r.wins, r.decided()),
                    r.wins,
                    r.losses,
                    r.draws,
                    r.timeouts,
                    r.errors,
                    percent(r.firstWins, r.firstGames),
                    percent(r.wins - r.firstWins, r.decided() - r.firstGames),
                    r.decided() == 0 ? 0 : (double) r.turns / r.decided()));
        }
        return out.toString().replace("\r", "");
    }

    /** Rows and columns in ranking order; each cell "won:lost" from the row deck's view. */
    String matrixCsv() {
        List<Row> order = ranking();
        StringBuilder out = new StringBuilder("deck");
        order.forEach(r -> out.append(',').append(r.deck));
        out.append('\n');
        for (Row row : order) {
            out.append(row.deck);
            for (Row other : order) {
                out.append(',');
                if (row != other) {
                    out.append(wins.get(row.deck).getOrDefault(other.deck, 0))
                            .append(':')
                            .append(wins.get(other.deck).getOrDefault(row.deck, 0));
                }
            }
            out.append('\n');
        }
        return out.toString();
    }

    private static String percent(int part, int all) {
        return all == 0 ? "-" : String.format(Locale.ROOT, "%.1f%%", 100.0 * part / all);
    }

    /** Wilson interval: the true win rate lies in it with 95% probability; also sensible for few games. */
    static String range(int won, int all) {
        if (all == 0) {
            return "-";
        }
        double z = 1.96;
        double p = (double) won / all;
        double middle = (p + z * z / (2 * all)) / (1 + z * z / all);
        double half = z * Math.sqrt(p * (1 - p) / all + z * z / (4.0 * all * all)) / (1 + z * z / all);
        return String.format(Locale.ROOT, "%.0f-%.0f%%", 100 * (middle - half), 100 * (middle + half));
    }
}
