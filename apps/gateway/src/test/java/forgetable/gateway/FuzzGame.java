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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

/**
 * One fuzz game (phase 037) in a room of a fresh gateway, watched by a spectator (FuzzSpectator). Three kinds:
 * <ul>
 *   <li><b>constructed:</b> one FuzzBot against Forge's AI, sample decks on both sides;
 *   <li><b>commander:</b> two FuzzBots and Forge's AI for the other seats (3 or 4 in all), Forge's commander precons
 *       for the bots, a random commander precon for each AI (phase 050);
 *   <li><b>puzzle:</b> one FuzzBot plays one of Forge's puzzles (phase 053), Forge enforces its goal and turn limit.
 * </ul>
 * Only a constructed game repeats exactly with the same seeds: in Commander two bots and several AI players act at
 * the same time, and the gateway draws the AI players' decks itself.
 */
final class FuzzGame {

    /**
     * Everything that decides a game: the mode (constructed, commander, puzzle), Forge's seed (shuffles, AI), the bot's
     * seed, both decks (constructed only: file names in decks/, null otherwise), the AI level (null = Forge's
     * default) and the number of seats (commander: 3 or 4, otherwise 2). In Commander and puzzles the bots' precons
     * or the puzzle are drawn from Forge's lists with the game seed, so the seeds name them too.
     */
    record Setup(String mode, long gameSeed, long botSeed, String deck, String aiDeck, String aiLevel, int seats) {

        /** A constructed game (the only kind before Commander and puzzles were fuzzed). */
        static Setup constructed(long gameSeed, long botSeed, String deck, String aiDeck, String aiLevel) {
            return new Setup(CONSTRUCTED, gameSeed, botSeed, deck, aiDeck, aiLevel, 2);
        }

        /** The one command that plays exactly this game again (Commander: the same seeds and bot decks). */
        String repeatCommand() {
            String test = mode.equals(CONSTRUCTED) ? "FuzzTest" : "FuzzCommanderPuzzleTest";
            String common = "cd apps/gateway && mvn -q test -Dtest=" + test + " -Dfuzz.gameSeed=" + gameSeed
                    + " -Dfuzz.botSeed=" + botSeed + (aiLevel == null ? "" : " -Dfuzz.aiLevel=" + aiLevel);
            if (mode.equals(CONSTRUCTED)) {
                return common + " -Dfuzz.deck=" + deck + " -Dfuzz.aiDeck=" + aiDeck;
            }
            return common + " -Dfuzz.mode=" + mode + (mode.equals(COMMANDER) ? " -Dfuzz.seats=" + seats : "");
        }
    }

    static final String CONSTRUCTED = "constructed";
    static final String COMMANDER = "commander";
    static final String PUZZLE = "puzzle";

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

    /** Constructed game number {@code index} of a run with this seed: its seeds, decks and AI level. */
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
        return Setup.constructed(gameSeed, botSeed, deck, aiDeck, AI_LEVELS[r.nextInt(AI_LEVELS.length)]);
    }

    /**
     * Commander or puzzle game number {@code index} of a run: its own stream of numbers per mode, so that more games
     * of one kind leave the games of the other kinds as they were.
     */
    static Setup setup(String mode, long runSeed, int index) {
        SplittableRandom r = new SplittableRandom(runSeed * 1_000_003L + index + (long) mode.hashCode() * 7_919L);
        long gameSeed = 1 + r.nextInt(999_999_999);
        long botSeed = 1 + r.nextInt(999_999_999);
        String aiLevel = AI_LEVELS[r.nextInt(AI_LEVELS.length)];
        return new Setup(mode, gameSeed, botSeed, null, null, aiLevel, mode.equals(COMMANDER) ? 3 + r.nextInt(2) : 2);
    }

    /** Plays the game; a failed one is written to settings.out(). keepStates: see FuzzBot.Decision. */
    static Result play(Setup setup, FuzzSettings settings, boolean keepStates) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        FuzzAiProfiles.useWithoutMonteCarlo(); // repeatable AI, see there (Forge is loaded by now)
        int bugReportsBefore = HeadlessGuiBase.bugReportCount();
        List<TestClient> clients = new ArrayList<>();
        List<FuzzBot> bots = new ArrayList<>();
        FuzzSpectator spectator = null;
        FuzzBot.Outcome outcome;
        String chosen = "";
        try {
            TestClient first = TestClient.connect(port);
            clients.add(first);
            bots.add(new FuzzBot(first, setup.botSeed(), settings, keepStates));
            switch (setup.mode()) {
                case CONSTRUCTED -> {
                    String code = createRoom(first, "Fuzz", "ai", GameHarness.deck(setup.aiDeck()), setup, null);
                    spectator = FuzzSpectator.watch(port, code);
                    setDeck(first, GameHarness.deck(setup.deck()), setup.deck());
                    // Right before the game starts: Forge shuffles and the AI decides with these numbers.
                    GameSeed.apply(setup.gameSeed());
                    first.msg("type", "setReady", "ready", true);
                }
                case COMMANDER -> {
                    SplittableRandom pick = new SplittableRandom(setup.gameSeed());
                    List<String> precons = commanderPrecons(first);
                    String deck0 = precons.get(pick.nextInt(precons.size()));
                    String deck1 = precons.get(pick.nextInt(precons.size()));
                    chosen = deck0 + " / " + deck1;
                    String code = createRoom(first, "Fuzz", "human", null, setup, setup.seats());
                    TestClient second = TestClient.connect(port);
                    clients.add(second);
                    // The second bot's seed: another number from the first one's, so one seed names both.
                    bots.add(new FuzzBot(second, new SplittableRandom(setup.botSeed()).nextLong(), settings, false));
                    second.msg("type", "joinRoom", "code", code, "playerName", "Fuzz Two");
                    second.await("joined", m -> true, Duration.ofSeconds(10));
                    first.msg("type", "fillWithAi");
                    first.await(
                            "room",
                            m -> m.path("seats").size() == setup.seats()
                                    && m.path("seats")
                                            .path(setup.seats() - 1)
                                            .path("kind")
                                            .asText()
                                            .equals("ai"),
                            Duration.ofSeconds(60));
                    spectator = FuzzSpectator.watch(port, code);
                    setDeck(first, preconDeck(first, deck0), deck0);
                    setDeck(second, preconDeck(first, deck1), deck1);
                    GameSeed.apply(setup.gameSeed());
                    first.msg("type", "setReady", "ready", true);
                    second.msg("type", "setReady", "ready", true);
                }
                case PUZZLE -> {
                    first.msg("type", "getPuzzles");
                    JsonNode puzzles = first.await("puzzles", m -> true, Duration.ofSeconds(30))
                            .path("puzzles");
                    chosen = puzzles.get(new SplittableRandom(setup.gameSeed()).nextInt(puzzles.size()))
                            .path("id")
                            .asText();
                    // A puzzle room starts at once, so the spectator comes in while the game runs (a latecomer).
                    GameSeed.apply(setup.gameSeed());
                    first.msg("type", "startPuzzle", "playerName", "Fuzz", "puzzleId", chosen);
                    String code = first.await("joined", m -> true, Duration.ofSeconds(10))
                            .path("roomCode")
                            .asText();
                    spectator = FuzzSpectator.watch(port, code);
                }
                default -> throw new IllegalArgumentException("unknown fuzz mode " + setup.mode());
            }
            outcome = playAll(bots);
            if (!chosen.isEmpty()) {
                outcome = withDetail(outcome, outcome.detail() + "; " + chosen);
            }
            List<String> problems = new ArrayList<>(outcome.problems());
            String winner = null;
            for (FuzzBot bot : bots) {
                winner = winner == null ? bot.gameOverWinner() : winner;
            }
            // The spectator's view is only worth checking when the game itself went through.
            if (!outcome.failed()) {
                for (String p : spectator.problems(clients, winner)) {
                    problems.add(p);
                }
            }
            // Forge reports some crashes on its game thread after the last message; give it a moment.
            Thread.sleep(200);
            int bugReports = HeadlessGuiBase.bugReportCount() - bugReportsBefore;
            if (bugReports > 0) {
                problems.add(bugReports + " crash report(s) by Forge (\"Report a Crash\" in the output)");
            }
            outcome = new FuzzBot.Outcome(
                    outcome.kind(), outcome.detail(), outcome.turn(), outcome.decisions(), outcome.tally(), problems);
        } finally {
            for (TestClient client : clients) {
                try {
                    client.close();
                } catch (Exception e) {
                    System.err.println("closing a fuzz client failed: " + e);
                }
            }
            if (spectator != null) {
                spectator.close();
            }
            server.stop();
            FuzzAiProfiles.restore();
        }
        // keepStates (the repeat test): always written, numbered, so two runs can be compared message by message.
        String name = "fuzz-" + (setup.mode().equals(CONSTRUCTED) ? "" : setup.mode() + "-") + setup.gameSeed() + "-"
                + setup.botSeed() + (keepStates ? "-run" + RUNS.incrementAndGet() : "");
        Path transcript = null;
        if (outcome.failed() || keepStates) {
            for (int i = 0; i < bots.size(); i++) {
                Path file = write(setup, outcome, bots.get(i), clients.get(i), settings.out(), name + seat(i));
                transcript = transcript == null ? file : transcript;
            }
            if (spectator != null) {
                write(setup, outcome, null, spectator.client, settings.out(), name + "-spectator");
            }
        }
        return new Result(setup, outcome, List.copyOf(bots.get(0).decisions), transcript);
    }

    /** "" for the first bot (as before Commander), "-seat1" for the second. */
    private static String seat(int i) {
        return i == 0 ? "" : "-seat" + i;
    }

    /** Creates the room and returns its invite code. aiDeck: constructed only; seats: null = two. */
    private static String createRoom(
            TestClient client, String name, String opponent, String aiDeck, Setup setup, Integer seats)
            throws InterruptedException {
        client.msg(
                "type",
                "createRoom",
                "playerName",
                name,
                "opponent",
                opponent,
                "aiDeck",
                aiDeck,
                "aiLevel",
                setup.aiLevel(),
                "mode",
                setup.mode(),
                "seats",
                seats);
        return client.await("joined", m -> true, Duration.ofSeconds(10))
                .path("roomCode")
                .asText();
    }

    private static void setDeck(TestClient client, String deckText, String deckName) throws InterruptedException {
        int before = client.ofType("deckResult").size();
        client.msg("type", "setDeck", "deck", deckText);
        client.await("deckResult", m -> client.ofType("deckResult").size() > before, Duration.ofSeconds(30));
        List<JsonNode> results = client.ofType("deckResult");
        JsonNode deckResult = results.get(results.size() - 1);
        if (!deckResult.path("ok").asBoolean()) {
            throw new AssertionError("deck " + deckName + " refused: " + deckResult);
        }
    }

    /** Ids of Forge's commander precons that Forge finds legal in Commander, in the gateway's order. */
    private static List<String> commanderPrecons(TestClient client) throws InterruptedException {
        client.msg("type", "getPrecons");
        List<String> ids = new ArrayList<>();
        for (JsonNode p :
                client.await("precons", m -> true, Duration.ofSeconds(120)).path("decks")) {
            if (p.path("source").asText().equals("commander")
                    && p.path("formats").toString().contains("\"Commander\"")) {
                ids.add(p.path("id").asText());
            }
        }
        if (ids.isEmpty()) {
            throw new AssertionError("no commander precon in the list");
        }
        return ids;
    }

    private static String preconDeck(TestClient client, String id) throws InterruptedException {
        client.msg("type", "getPreconDeck", "id", id);
        return client.await("preconDeck", m -> m.path("id").asText().equals(id), Duration.ofSeconds(30))
                .path("deck")
                .asText();
    }

    /**
     * Plays every bot until it is done; the first bot on this thread, the others on threads of their own (Commander).
     * One outcome for all: the first failed one, otherwise the first bot's; problems of all bots, by seat.
     */
    private static FuzzBot.Outcome playAll(List<FuzzBot> bots) throws Exception {
        if (bots.size() == 1) {
            return bots.get(0).play();
        }
        ExecutorService pool = Executors.newFixedThreadPool(bots.size() - 1);
        try {
            List<Future<FuzzBot.Outcome>> others = new ArrayList<>();
            for (FuzzBot bot : bots.subList(1, bots.size())) {
                others.add(pool.submit(bot::play));
            }
            List<FuzzBot.Outcome> outcomes = new ArrayList<>();
            outcomes.add(bots.get(0).play());
            for (Future<FuzzBot.Outcome> f : others) {
                outcomes.add(f.get());
            }
            FuzzBot.Outcome main = outcomes.get(0);
            List<String> problems = new ArrayList<>();
            for (int i = 0; i < outcomes.size(); i++) {
                FuzzBot.Outcome o = outcomes.get(i);
                if (o.failed() && !main.failed()) {
                    main = o;
                }
                for (String p : o.problems()) {
                    problems.add("seat " + i + ": " + p);
                }
            }
            StringBuilder detail = new StringBuilder();
            for (int i = 0; i < outcomes.size(); i++) {
                detail.append(i == 0 ? "" : "; ")
                        .append("seat ")
                        .append(i)
                        .append(' ')
                        .append(outcomes.get(i).kind())
                        .append(" (")
                        .append(outcomes.get(i).detail())
                        .append(')');
            }
            return new FuzzBot.Outcome(
                    main.kind(), detail.toString(), main.turn(), main.decisions(), main.tally(), problems);
        } finally {
            pool.shutdownNow();
        }
    }

    private static FuzzBot.Outcome withDetail(FuzzBot.Outcome o, String detail) {
        return new FuzzBot.Outcome(o.kind(), detail, o.turn(), o.decisions(), o.tally(), o.problems());
    }

    /**
     * The transcript of a failed game: a first line with seeds, decks, outcome and repeat command, then every message
     * in order, the bot's own as {"type":"_sent"} (as in the other game tests' target/*.jsonl), then its decisions
     * (bot null: the spectator, no decisions).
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
        if (bot != null) {
            for (FuzzBot.Decision d : bot.decisions) {
                ObjectNode n = TestClient.JSON.valueToTree(d);
                n.put("type", "_decision");
                out.append(n).append('\n');
            }
        }
        Files.writeString(file, out);
        return file;
    }
}
