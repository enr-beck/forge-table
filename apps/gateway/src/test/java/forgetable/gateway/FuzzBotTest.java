package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;

/** What the fuzz bot does with certain messages. No game and no gateway: the bot only reads the messages given here. */
class FuzzBotTest {

    private static final Duration STALL = Duration.ofMillis(100);
    private static final Duration LARGE_BOARD_STALL = Duration.ofMillis(600);

    @Test
    void silenceIsAStall() throws Exception {
        FuzzBot.Outcome outcome = playSilentGame("{\"type\":\"room\",\"phase\":\"playing\"}");
        assertEquals("stall", outcome.kind());
        assertTrue(outcome.detail().contains(STALL.toString()), outcome.detail());
    }

    /**
     * After the warning of a huge board Forge may need long for one effect, until BoardGuard ends the game (nightly
     * fuzz run of 2027-01-01: 32 s). The bot waits longer then, but not for good.
     */
    @Test
    void afterTheBoardWarningTheBotWaitsLonger() throws Exception {
        long start = System.nanoTime();
        FuzzBot.Outcome outcome = playSilentGame("{\"type\":\"boardLimit\",\"reached\":false,\"kind\":\"permanents\"}");
        assertEquals("stall", outcome.kind());
        assertTrue(outcome.detail().contains(LARGE_BOARD_STALL.toString()), outcome.detail());
        assertTrue(System.nanoTime() - start >= LARGE_BOARD_STALL.toNanos(), "gave up too early");
    }

    /** The warning may come just before the time limit of the game (nightly fuzz run of 2027-01-02: 100 s of silence). */
    @Test
    void afterTheBoardWarningTheGameGetsMoreTime() throws Exception {
        SilentClient client = new SilentClient("{\"type\":\"boardLimit\",\"reached\":false,\"kind\":\"permanents\"}");
        FuzzBot.Outcome outcome = bot(client, LARGE_BOARD_STALL.dividedBy(2)).play();
        assertEquals("stall", outcome.kind());
    }

    /** Without pings the gateway's heartbeat closes the connection of a bot that only waits. */
    @Test
    void theBotPingsWhileItWaits() throws Exception {
        assertTrue(FuzzBot.PING_EVERY.toSeconds() * 3 <= Config.heartbeatTimeoutSeconds(), "pings too rarely");
        SilentClient client = new SilentClient("{\"type\":\"boardLimit\",\"reached\":false,\"kind\":\"permanents\"}");
        FuzzBot bot = bot(client, Duration.ofSeconds(20));
        bot.pingEvery = Duration.ofMillis(100);
        bot.play();
        assertTrue(client.sent.size() >= 3, "pings: " + client.sent);
        assertTrue(client.sent.stream().allMatch(m -> m.contains("\"ping\"")), "sent: " + client.sent);
    }

    /** Puzzle PS_AER2: 14 was sacrificed for mana, but Forge still lists it as a source. */
    @Test
    void aCardThatIsGoneIsNotClickedWhilePaying() throws Exception {
        String state = "{\"type\":\"state\",\"state\":{\"youId\":0,\"players\":["
                + "{\"id\":0,\"hand\":[{\"id\":3}],\"battlefield\":[{\"id\":13}]},{\"id\":14,\"battlefield\":[]}]}}";
        String selection = "{\"type\":\"selection\",\"cardIds\":[],\"actionableIds\":[3,13,14]}";
        FuzzBot paying = bot(
                new SilentClient(state, selection, "{\"type\":\"buttons\",\"autoPay\":true}"), Duration.ofSeconds(20));
        paying.drain();
        assertEquals(Set.of("card 3", "card 13"), paying.promptChoices(false).keySet());

        // Elsewhere such an id would be a bug the run has to show.
        FuzzBot notPaying = bot(
                new SilentClient(state, selection, "{\"type\":\"buttons\",\"autoPay\":false}"), Duration.ofSeconds(20));
        notPaying.drain();
        assertEquals(
                Set.of("card 3", "card 13", "card 14"),
                notPaying.promptChoices(false).keySet());
    }

    /**
     * Puzzle PC_072115: every attacker must be blocked if able. Starts with two blockers on attacker 34; nobody can
     * block 36. A small stand-in for Forge: a click on an attacker chooses it, a click on a creature blocks or takes
     * the block back.
     */
    @Test
    void afterTwentyRefusalsTheBlockersSpreadOverTheAttackers() throws Exception {
        List<Integer> blockers = List.of(17, 18, 19);
        Map<Integer, List<Integer>> blocks = new TreeMap<>();
        List.of(34, 36, 38, 39).forEach(a -> blocks.put(a, new ArrayList<>()));
        blocks.get(34).addAll(List.of(17, 18));
        int chosen = 36;
        SilentClient client = new SilentClient("{\"type\":\"buttons\",\"block\":true}");
        FuzzBot bot = bot(client, Duration.ofSeconds(20));
        bot.drain();
        bot.refusedBlocks = 20;
        String click = "";
        for (int i = 0; i < 50 && !click.equals("ok"); i++) {
            client.add(combat(blocks));
            client.add("{\"type\":\"selection\",\"chosen\":[{\"kind\":\"card\",\"id\":" + chosen
                    + "}],\"actionableIds\":" + blockers + "}");
            bot.drain();
            click = bot.nextBlockClick();
            if (click.equals("ok")) {
                break;
            }
            Integer card = Integer.valueOf(click.substring("card ".length()));
            if (blocks.containsKey(card)) {
                chosen = card;
            } else if (!blocks.get(chosen).remove(card) && chosen != 36) {
                blocks.get(chosen).add(card);
            }
        }
        assertEquals("ok", click);
        assertEquals(
                List.of(1, 0, 1, 1), blocks.values().stream().map(List::size).toList(), "blocks: " + blocks);
        assertEquals(
                3, blocks.values().stream().flatMap(List::stream).distinct().count(), "blocks: " + blocks);
    }

    private static String combat(Map<Integer, List<Integer>> blocks) {
        List<String> attackers = new ArrayList<>();
        blocks.forEach((a, b) -> attackers.add("{\"attackerId\":" + a + ",\"blockerIds\":" + b + "}"));
        return "{\"type\":\"state\",\"state\":{\"players\":[],\"combat\":{\"attackers\":" + attackers + "}}}";
    }

    /** One message, then nothing more. */
    private static FuzzBot.Outcome playSilentGame(String message) throws Exception {
        return bot(new SilentClient(message), Duration.ofSeconds(20)).play();
    }

    /** A connection to nowhere: it has the messages given to it and keeps what the bot sends. */
    private static class SilentClient extends TestClient {
        final List<String> sent = new ArrayList<>();

        SilentClient(String... messages) throws Exception {
            for (String m : messages) {
                add(m);
            }
        }

        void add(String message) throws Exception {
            received.add(JSON.readTree(message));
        }

        @Override
        void send(String json) {
            sent.add(json);
        }
    }

    private static FuzzBot bot(TestClient client, Duration gameTime) {
        FuzzSettings settings = new FuzzSettings(
                1,
                0,
                0,
                1,
                null,
                gameTime,
                30,
                16,
                150,
                STALL,
                LARGE_BOARD_STALL,
                Duration.ofMillis(10),
                Duration.ofMillis(1500),
                Path.of("target/fuzz"));
        return new FuzzBot(null, client, 1, settings, false);
    }
}
