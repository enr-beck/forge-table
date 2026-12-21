package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.forge.GameSeed;
import forgetable.gateway.server.GatewayServer;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Stream;

/**
 * Bot run (phase 032): {@link RandomBot} plays the sample decks against Forge's AI through a real gateway and
 * reports everything that looks wrong. Not a test class, because it takes long: started by hand with
 * {@code mvn -q test-compile exec:exec@bot-run}, see docs/development.md.
 *
 * Arguments: decks (names separated by commas, or "all"), first seed, number of games per deck. The AI plays
 * another sample deck, chosen by the seed. Games with findings leave a transcript and Forge's output in
 * target/bot-run/.
 */
final class BotRunMain {

    private static final Path OUT = Path.of("target", "bot-run");

    private static final String HARMLESS = "harmless";
    /** Creatures without power: something to target and to fight, but the AI cannot win with them. */
    private static final String HARMLESS_DECK = "30 Plains\n30 Ornithopter\n";

    private BotRunMain() {}

    public static void main(String[] args) throws Exception {
        List<String> all = new ArrayList<>();
        try (Stream<Path> files = Files.list(Path.of("../../decks"))) {
            files.map(f -> f.getFileName().toString())
                    .filter(f -> f.endsWith(".txt"))
                    .sorted()
                    .forEach(f -> all.add(f.replace(".txt", "")));
        }
        List<String> decks = args.length == 0 || "all".equals(args[0]) ? all : List.of(args[0].split(","));
        long firstSeed = args.length > 1 ? Long.parseLong(args[1]) : 1;
        int games = args.length > 2 ? Integer.parseInt(args[2]) : 1;
        Files.createDirectories(OUT);

        Map<String, Integer> covered = new TreeMap<>();
        TreeSet<String> cards = new TreeSet<>();
        int failed = 0;
        for (String deck : decks) {
            for (long seed = firstSeed; seed < firstSeed + games; seed++) {
                // Every second game against a harmless deck: the bot plays badly, so against a real one it
                // often dies before its expensive cards come up.
                String aiDeck = seed % 2 == 0
                        ? HARMLESS
                        : all.get((int) Math.floorMod(all.indexOf(deck) + seed * 7, (long) all.size()));
                failed += playOne(deck, aiDeck, seed, covered, cards) ? 0 : 1;
            }
        }
        System.out.println("COVERED " + covered + ", " + cards.size() + " different cards seen");
        System.out.println("DONE " + decks.size() * games + " games, " + failed + " with findings");
        System.exit(0); // Forge's threads would keep the program running
    }

    /** Plays one game and prints its line; true = nothing found. */
    private static boolean playOne(
            String deck, String aiDeck, long seed, Map<String, Integer> covered, TreeSet<String> cards)
            throws Exception {
        PrintStream out = System.out;
        PrintStream err = System.err;
        ByteArrayOutputStream log = new ByteArrayOutputStream();
        PrintStream capture = new PrintStream((OutputStream) log, true, StandardCharsets.UTF_8);
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        System.setOut(capture);
        System.setErr(capture);
        TestClient client = null;
        RandomBot bot = null;
        String end;
        long start = System.nanoTime();
        Map<String, String> findings = new TreeMap<>();
        try {
            client = TestClient.connect(port);
            bot = new RandomBot(client, seed);
            client.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    HARMLESS.equals(aiDeck) ? HARMLESS_DECK : GameHarness.deck(aiDeck + ".txt"),
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            client.await("joined", m -> true, Duration.ofSeconds(10));
            client.msg("type", "setDeck", "deck", GameHarness.deck(deck + ".txt"));
            client.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            GameSeed.apply(seed);
            client.msg("type", "setReady", "ready", true);
            RandomBot.End result = bot.play();
            end = result.toString();
            if (result == RandomBot.End.STALLED || result == RandomBot.End.STUCK) {
                findings.put(result.toString(), TestClient.gameThreadDump());
            }
        } catch (Exception | AssertionError e) {
            end = "FAILED";
            findings.put("FAILED", e.toString());
        } finally {
            System.setOut(out);
            System.setErr(err);
            server.stop();
        }
        long seconds = (System.nanoTime() - start) / 1_000_000_000;
        if (bot != null) {
            findings.putAll(bot.findings);
            bot.covered.forEach((k, v) -> covered.merge(k, v, Integer::sum));
            cards.addAll(bot.cardsSeen);
        }
        String text = log.toString(StandardCharsets.UTF_8);
        exceptions(text, findings);

        String name = deck + "-vs-" + aiDeck + "-" + seed;
        out.printf(
                "GAME %s: %s, turn %d, %d actions, %d s%n",
                name, end, bot == null ? 0 : bot.turn, bot == null ? 0 : bot.actions, seconds);
        findings.forEach((k, v) -> out.println("  FOUND " + k + "\n        " + v.replace("\n", "\n        ")));
        if (!findings.isEmpty()) {
            Files.writeString(OUT.resolve(name + ".log"), text);
            if (client != null) {
                StringBuilder lines = new StringBuilder();
                synchronized (client.received) {
                    for (JsonNode m : client.received) {
                        lines.append(m).append('\n');
                    }
                }
                Files.writeString(OUT.resolve(name + ".jsonl"), lines);
            }
        }
        if (client != null) {
            client.abort();
        }
        return findings.isEmpty();
    }

    /** Exceptions in Forge's and the gateway's output, one finding per exception and place it was thrown. */
    private static void exceptions(String log, Map<String, String> findings) {
        List<String> lines = log.lines().toList();
        for (int i = 0; i + 1 < lines.size(); i++) {
            boolean trace = !lines.get(i).startsWith("\tat") && lines.get(i + 1).startsWith("\tat");
            if (!trace) {
                continue;
            }
            // Up to three places in Forge or the gateway; library code says little about the cause.
            List<String> places = lines.subList(i + 1, lines.size()).stream()
                    .takeWhile(l -> l.startsWith("\tat"))
                    .filter(l -> l.contains("at forge"))
                    .limit(3)
                    .map(l -> l.replaceAll(".*\\((.*)\\)", "$1"))
                    .toList();
            String what = lines.get(i);
            findings.putIfAbsent(
                    "EXCEPTION " + what.replaceFirst("^Caused by: ", "").replaceAll("[:\\[].*", "") + " " + places,
                    what);
        }
    }
}
