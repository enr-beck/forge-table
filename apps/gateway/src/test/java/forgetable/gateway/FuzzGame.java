package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import forgetable.gateway.forge.GameSeed;
import forgetable.gateway.forge.HeadlessGuiBase;
import forgetable.gateway.server.GatewayServer;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.SplittableRandom;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

/** One fuzz game (phase 037): a FuzzBot against Forge's AI in a room of a fresh gateway. */
final class FuzzGame {

    /**
     * Everything that decides a game: Forge's seed (shuffles, AI), the bot's seed, both decks (file names in decks/)
     * and the AI level (null = Forge's default).
     */
    record Setup(long gameSeed, long botSeed, String deck, String aiDeck, String aiLevel) {

        /** The one command that plays exactly this game again. */
        String repeatCommand() {
            return "cd apps/gateway && mvn -q test -Dtest=FuzzTest -Dfuzz.gameSeed=" + gameSeed + " -Dfuzz.botSeed="
                    + botSeed + " -Dfuzz.deck=" + deck + " -Dfuzz.aiDeck=" + aiDeck
                    + (aiLevel == null ? "" : " -Dfuzz.aiLevel=" + aiLevel);
        }
    }

    /** What happened; transcript = where the failed game was written, else null. */
    record Result(Setup setup, FuzzBot.Outcome outcome, List<FuzzBot.Decision> decisions, Path transcript) {}

    private static final AtomicInteger RUNS = new AtomicInteger();

    private static final String[] AI_LEVELS = {null, "normal", "hard", "hardest"};

    /**
     * Never drawn as the AI's deck (the bot may still play it): with the card Flashback in its graveyard, the AI of
     * Forge 2.0.16 asks itself the same question without end (StackOverflowError, caught), so games run into the
     * time limit. Fixed in Forge after 2.0.16; remove this with that update (phase 042, open items).
     */
    private static final String NOT_FOR_THE_AI = "izzet-spells-control.txt";

    private FuzzGame() {}

    /** The sample decks the client offers (decks/backup is left out, see CLAUDE.md), sorted by name. */
    static List<String> sampleDecks() throws IOException {
        try (Stream<Path> files = Files.list(Path.of("../../decks"))) {
            return files.map(p -> p.getFileName().toString())
                    .filter(n -> n.endsWith(".txt"))
                    .sorted()
                    .toList();
        }
    }

    /** Game number {@code index} of a run with this seed: its seeds, decks and AI level. */
    static Setup setup(long runSeed, int index, List<String> decks) {
        // SplittableRandom mixes its seed well; java.util.Random gives near-equal first numbers for neighbouring seeds.
        SplittableRandom r = new SplittableRandom(runSeed * 1_000_003L + index);
        long gameSeed = 1 + r.nextInt(999_999_999);
        long botSeed = 1 + r.nextInt(999_999_999);
        String deck = decks.get(r.nextInt(decks.size()));
        String aiDeck;
        do { // draw again instead of a shorter list: all other games of a run seed stay the same
            aiDeck = decks.get(r.nextInt(decks.size()));
        } while (aiDeck.equals(NOT_FOR_THE_AI));
        return new Setup(gameSeed, botSeed, deck, aiDeck, AI_LEVELS[r.nextInt(AI_LEVELS.length)]);
    }

    /** Plays the game; a failed one is written to settings.out(). keepStates: see FuzzBot.Decision. */
    static Result play(Setup setup, FuzzSettings settings, boolean keepStates) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        FuzzAiProfiles.useWithoutMonteCarlo(); // repeatable AI, see there (Forge is loaded by now)
        int bugReportsBefore = HeadlessGuiBase.bugReportCount();
        TestClient client = TestClient.connect(port);
        FuzzBot.Outcome outcome;
        FuzzBot bot = new FuzzBot(client, setup.botSeed(), settings, keepStates);
        try {
            client.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Fuzz",
                    "opponent",
                    "ai",
                    "aiDeck",
                    GameHarness.deck(setup.aiDeck()),
                    "aiLevel",
                    setup.aiLevel(),
                    "mode",
                    "constructed",
                    "seats",
                    null);
            client.await("joined", m -> true, Duration.ofSeconds(10));
            client.msg("type", "setDeck", "deck", GameHarness.deck(setup.deck()));
            client.await("deckResult", m -> true, Duration.ofSeconds(10));
            JsonNode deckResult = client.ofType("deckResult").get(0);
            if (!deckResult.path("ok").asBoolean()) {
                throw new AssertionError("deck " + setup.deck() + " refused: " + deckResult);
            }
            // Right before the game starts: Forge shuffles and the AI decides with these numbers.
            GameSeed.apply(setup.gameSeed());
            client.msg("type", "setReady", "ready", true);
            outcome = bot.play();
            // Forge reports some crashes on its game thread after the last message; give it a moment.
            Thread.sleep(200);
            int bugReports = HeadlessGuiBase.bugReportCount() - bugReportsBefore;
            if (bugReports > 0) {
                List<String> problems = new ArrayList<>(outcome.problems());
                problems.add(bugReports + " crash report(s) by Forge (\"Report a Crash\" in the output)");
                outcome = new FuzzBot.Outcome(
                        outcome.kind(),
                        outcome.detail(),
                        outcome.turn(),
                        outcome.decisions(),
                        outcome.tally(),
                        problems);
            }
        } finally {
            try {
                client.close();
            } catch (Exception e) {
                System.err.println("closing the fuzz client failed: " + e);
            }
            server.stop();
            FuzzAiProfiles.restore();
        }
        // keepStates (the repeat test): always written, numbered, so two runs can be compared message by message.
        String name = "fuzz-" + setup.gameSeed() + "-" + setup.botSeed()
                + (keepStates ? "-run" + RUNS.incrementAndGet() : "");
        Path transcript =
                outcome.failed() || keepStates ? write(setup, outcome, bot, client, settings.out(), name) : null;
        return new Result(setup, outcome, List.copyOf(bot.decisions), transcript);
    }

    /**
     * The transcript of a failed game: a first line with seeds, decks, outcome and repeat command, then every message
     * in order, the bot's own as {"type":"_sent"} (as in the other game tests' target/*.jsonl), then its decisions.
     */
    private static Path write(
            Setup setup, FuzzBot.Outcome outcome, FuzzBot bot, TestClient client, Path dir, String name)
            throws IOException {
        Files.createDirectories(dir);
        Path file = dir.resolve(name + ".jsonl");
        ObjectNode head = TestClient.JSON.createObjectNode();
        head.put("type", "_fuzz");
        head.set("setup", TestClient.JSON.valueToTree(setup));
        head.set("outcome", TestClient.JSON.valueToTree(outcome));
        head.put("repeat", setup.repeatCommand());
        StringBuilder out = new StringBuilder(head.toString()).append('\n');
        synchronized (client.received) {
            for (JsonNode m : client.received) {
                out.append(m).append('\n');
            }
        }
        for (FuzzBot.Decision d : bot.decisions) {
            ObjectNode n = TestClient.JSON.valueToTree(d);
            n.put("type", "_decision");
            out.append(n).append('\n');
        }
        Files.writeString(file, out);
        return file;
    }
}
