package forgetable.gateway.sim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Plan, result files and report of the AI tournament (phase 042), without Forge. */
class TournamentTest {

    private static final Map<String, String> DECKS = new TreeMap<>(Map.of("a", "1 Forest", "b", "1 Island", "c", "x"));

    @Test
    void everyPairingPlaysEquallyOftenWithSwappedSeats() {
        List<Tournament.Planned> plan = Tournament.plan(DECKS, 4, 1, "Default");
        assertEquals(12, plan.size());
        assertEquals(12, new HashSet<>(plan).size(), "every game has its own seed");
        assertEquals(2, count(plan, "a", "b"));
        assertEquals(2, count(plan, "b", "a"));
        assertEquals(plan, Tournament.plan(DECKS, 4, 1, "Default"));
        assertEquals(
                plan.subList(0, 6), Tournament.plan(DECKS, 2, 1, "Default"), "more games keep the ones already played");
    }

    @Test
    void aChangedDeckGetsNewGamesOnlyForItself() {
        Map<String, String> changed = new TreeMap<>(DECKS);
        changed.put("c", "y");
        List<Tournament.Planned> kept = Tournament.plan(changed, 1, 1, "Default");
        kept.retainAll(Tournament.plan(DECKS, 1, 1, "Default"));
        assertEquals(1, kept.size());
        assertEquals("b", kept.get(0).deck2());
    }

    @Test
    void oneDeckPlaysTheSameGamesAsInTheWholeTournament() {
        List<Tournament.Planned> all = Tournament.plan(DECKS, 2, 1, "Default");
        List<Tournament.Planned> games = Tournament.only("b", "same", all);
        assertEquals(4, games.size());
        assertTrue(all.containsAll(games));
        assertEquals(all, Tournament.only("all", "same", all));
        assertThrows(IllegalArgumentException.class, () -> Tournament.only("z", "same", all));
    }

    @Test
    void oneDeckCanHaveAnotherAi() {
        List<Tournament.Planned> all = Tournament.plan(DECKS, 2, 1, "Default");
        List<Tournament.Planned> games = Tournament.only("b", "Hardest", all);
        assertEquals(4, games.size());
        for (Tournament.Planned g : games) {
            assertEquals(g.deck1().equals("b") ? "Hardest" : "Default", g.ai1());
            assertEquals(g.deck2().equals("b") ? "Hardest" : "Default", g.ai2());
        }
        assertThrows(IllegalArgumentException.class, () -> Tournament.only("all", "Hardest", all));
    }

    @Test
    void readsResultsAndSkipsACutOffLine(@TempDir Path dir) throws Exception {
        Tournament.Played game = new Tournament.Played("a", "b", 7, "a", "b", "win", 9, 1000, null, "Hard");
        Files.writeString(
                dir.resolve("games-0.jsonl"), "\n" + Tournament.JSON.writeValueAsString(game) + "\n{\"deck1\":\"a");
        assertEquals(Map.of(game.planned(), game), Tournament.readPlayed(dir));
    }

    @Test
    void ranksByWinsOfDecidedGames() {
        TournamentReport report = new TournamentReport(
                DECKS.keySet(),
                List.of(
                        new Tournament.Played("a", "b", 1, "b", "b", "win", 10, 1000, null, "Hard"),
                        new Tournament.Played("b", "a", 2, "b", "a", "win", 6, 1000, null, "Hard"),
                        new Tournament.Played("a", "c", 3, "a", "a", "win", 8, 1000, null, "Hard"),
                        new Tournament.Played("b", "c", 4, null, "c", "timeout", 30, 5000, null, "Hard")));
        String text = report.markdown();
        assertTrue(
                text.contains("| 1 | b | Default | 100.0% | 34-100% | 2 | 0 | 0 | 1 | 0 | 100.0% | 100.0% | 8.0 |"),
                text);
        assertTrue(text.contains("| 2 | a | Default | 33.3% |"), text);
        assertTrue(text.contains("first turn won 66.7%"), text);
        assertEquals("deck,b,a,c\nb,,2:0,0:0\na,0:2,,1:0\nc,0:0,0:1,\n", report.matrixCsv());
    }

    private static long count(List<Tournament.Planned> plan, String deck1, String deck2) {
        return plan.stream()
                .filter(g -> g.deck1().equals(deck1) && g.deck2().equals(deck2))
                .count();
    }
}
