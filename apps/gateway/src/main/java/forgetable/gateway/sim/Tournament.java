package forgetable.gateway.sim;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.SplittableRandom;
import java.util.stream.Stream;

/**
 * The plan of an AI tournament (phase 042): every deck against every other deck, and the files with the
 * games already played. No Forge in here, so it is quick to test.
 */
final class Tournament {

    static final ObjectMapper JSON = new ObjectMapper();

    /** A game to play. Deck names are the file names without ".txt"; deck1 sits in seat 1. ai1, ai2: Forge's AI profiles. */
    record Planned(String deck1, String deck2, long seed, String ai1, String ai2) {}

    /**
     * A played game, one line in a games-N.jsonl file.
     *
     * @param winner deck name, null if nobody won
     * @param first deck that had the first turn, null if the game never got that far
     * @param ai1 Forge's AI profile of deck1, "Default" in older files without it
     * @param end "win", "draw", "timeout" (stopped after the time limit) or "error" (Forge crashed)
     */
    record Played(
            String deck1,
            String deck2,
            long seed,
            String winner,
            String first,
            String end,
            int turn,
            long millis,
            String ai1,
            String ai2) {
        Played {
            ai1 = ai1 == null ? AiVsAiGame.DEFAULT_AI : ai1;
            ai2 = ai2 == null ? AiVsAiGame.DEFAULT_AI : ai2;
        }

        Planned planned() {
            return new Planned(deck1, deck2, seed, ai1, ai2);
        }
    }

    private Tournament() {}

    /** Reads all deck lists (*.txt) of a folder: name to text, sorted by name. */
    static Map<String, String> readDecks(Path dir) throws IOException {
        Map<String, String> decks = new java.util.TreeMap<>();
        try (Stream<Path> files = Files.list(dir)) {
            for (Path p : files.filter(f -> f.getFileName().toString().endsWith(".txt"))
                    .toList()) {
                String name = p.getFileName().toString().replaceFirst("\\.txt$", "");
                // Same text on Windows and Linux, because the seeds depend on it.
                decks.put(name, Files.readString(p, StandardCharsets.UTF_8).replace("\r", ""));
            }
        }
        return decks;
    }

    /**
     * All games, round by round, so a tournament stopped early has still played every pairing about equally
     * often. The seats swap every round; who has the first turn is Forge's coin flip.
     */
    static List<Planned> plan(Map<String, String> decks, int gamesPerPair, long baseSeed, String ai) {
        List<String> names = new ArrayList<>(decks.keySet());
        List<Planned> games = new ArrayList<>();
        for (int round = 0; round < gamesPerPair; round++) {
            for (int a = 0; a < names.size(); a++) {
                for (int b = a + 1; b < names.size(); b++) {
                    String one = names.get(a);
                    String two = names.get(b);
                    long seed = seed(baseSeed, decks.get(one), decks.get(two), round);
                    games.add(
                            round % 2 == 0 ? new Planned(one, two, seed, ai, ai) : new Planned(two, one, seed, ai, ai));
                }
            }
        }
        return games;
    }

    /**
     * Only the games of one deck, with the same seeds as in the whole tournament; "all" keeps every game.
     *
     * @param ai AI profile for this deck, "same" = as the others
     */
    static List<Planned> only(String deck, String ai, List<Planned> plan) {
        if (deck.equals("all")) {
            if (!ai.equals("same")) {
                throw new IllegalArgumentException("An AI for one deck needs the deck's name");
            }
            return plan;
        }
        List<Planned> games = plan.stream()
                .filter(g -> g.deck1().equals(deck) || g.deck2().equals(deck))
                .map(g -> ai.equals("same")
                        ? g
                        : new Planned(
                                g.deck1(),
                                g.deck2(),
                                g.seed(),
                                g.deck1().equals(deck) ? ai : g.ai1(),
                                g.deck2().equals(deck) ? ai : g.ai2()))
                .toList();
        if (games.isEmpty()) {
            throw new IllegalArgumentException("No games for a deck named \"" + deck + "\"");
        }
        return games;
    }

    /**
     * The seed depends on the deck texts: after a deck is changed its games get new seeds and are played
     * again, all others are kept. SplittableRandom spreads similar numbers: java.util.Random gives nearly
     * the same first numbers for neighbouring seeds, so the coin flips would not be independent.
     */
    private static long seed(long baseSeed, String text1, String text2, int round) {
        long mixed = baseSeed * 1_000_003L + Objects.hash(text1, text2) * 31L + round;
        return new SplittableRandom(mixed).nextInt(1, 1_000_000_000); // short enough to type
    }

    /** All games found in the folder's games-*.jsonl files. A line cut off by a kill is skipped. */
    static Map<Planned, Played> readPlayed(Path dir) throws IOException {
        Map<Planned, Played> played = new HashMap<>();
        try (Stream<Path> files = Files.list(dir)) {
            for (Path p : files.filter(f -> f.getFileName().toString().matches("games-\\d+\\.jsonl"))
                    .toList()) {
                for (String line : Files.readAllLines(p, StandardCharsets.UTF_8)) {
                    if (line.isBlank()) {
                        continue;
                    }
                    try {
                        Played game = JSON.readValue(line, Played.class);
                        played.put(game.planned(), game);
                    } catch (JsonProcessingException e) {
                        // cut-off line: the game is simply played again
                    }
                }
            }
        }
        return played;
    }
}
