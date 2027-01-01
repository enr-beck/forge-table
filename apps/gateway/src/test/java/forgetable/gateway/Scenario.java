package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.Game;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.forge.HeadlessGuiBase;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import forgetable.gateway.server.GatewaySettings;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * A game that starts from a Forge game-state file (src/test/resources/scenarios/NAME.txt, the format of Forge's
 * puzzles) instead of shuffled decks: the bot is "human" in the file (seat 0), the AI is "ai". The bot does nothing by
 * itself; the test clicks and answers, and waits for what the gateway sends after its last action.
 * On close the transcript goes to target/scenario-NAME-N.jsonl (one message per line, N counts up per JVM).
 */
final class Scenario implements AutoCloseable {

    static final Duration WAIT = Duration.ofSeconds(20);
    /** Numbers the transcripts: several tests may start from the same file. */
    private static final AtomicInteger TRANSCRIPTS = new AtomicInteger();

    final String name;
    /** The bot's connection; a new one after reconnect(). */
    TestClient bot;
    /** The bot's connection is gone for good (drop()). */
    private boolean dropped;

    private final GatewayServer server;
    private final int port;
    private final int crashesBefore = HeadlessGuiBase.bugReportCount();
    /** Earlier connections of the bot (before reconnect), for the transcript. */
    private final List<TestClient> earlier = new ArrayList<>();
    /** Spectators of this game (watch()), closed with it. */
    private final List<FuzzSpectator> spectators = new ArrayList<>();
    /** Messages before this index came before the test's last action; await looks only after it. */
    private int mark;

    private Scenario(String name, GatewayServer server, int port, TestClient bot) {
        this.name = name;
        this.server = server;
        this.port = port;
        this.bot = bot;
    }

    static Path file(String name) {
        return Path.of("src/test/resources/scenarios", name + ".txt").toAbsolutePath();
    }

    /** Starts the game from the state file and waits until the bot has priority with the state applied. */
    static Scenario start(String name) throws Exception {
        return start(name, GameHarness.settings(120));
    }

    /** Like start(name), with other settings (e.g. a short reply timeout). */
    static Scenario start(String name, GatewaySettings settings) throws Exception {
        // Any legal deck: the state file replaces every zone.
        return start(name, settings, "constructed", null, "60 Island\n");
    }

    /**
     * A Commander room with this many seats (phase 050): the bot is p0, Forge's AI takes every other seat. The state
     * file names the players p0, p1, ... in seat order.
     */
    static Scenario startCommander(String name, int seats) throws Exception {
        return start(name, GameHarness.settings(120), "commander", seats, "99 Mountain\nCommander\n1 Krenko, Mob Boss");
    }

    /** A room of a mode in which Forge builds the decks (Momir Basic, MoJhoSto): the avatars join the state file's board. */
    static Scenario startFixedDeck(String name, String mode) throws Exception {
        return start(name, GameHarness.settings(120), mode, null, "");
    }

    private static Scenario start(String name, GatewaySettings settings, String mode, Integer seats, String deck)
            throws Exception {
        GatewayServer server = GameHarness.startServer(settings.withStartState(file(name)));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        Scenario scenario = new Scenario(name, server, port, bot);
        try {
            bot.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    null,
                    "aiLevel",
                    null,
                    "mode",
                    mode,
                    "seats",
                    seats);
            // The first Commander room of a test run is slow: Forge reads its data to build the AI's decks (3 s alone,
            // over 10 s on a busy CI machine). Every later room takes milliseconds.
            bot.await("joined", m -> true, Duration.ofSeconds(60));
            bot.msg("type", "setDeck", "deck", deck);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.msg("type", "setReady", "ready", true);
            // The first prompt with priority comes after the state file was applied (Forge's start-game hook).
            // Applying it may ask questions already (e.g. a battle's replacement effects): the first option each.
            JsonNode first = scenario.await(m -> "request".equals(m.path("type").asText())
                    || ("prompt".equals(m.path("type").asText())
                            && m.path("priority").asBoolean()));
            while ("request".equals(first.path("type").asText())) {
                String kind = first.path("request").path("kind").asText();
                int n = first.path("request")
                        .path("order".equals(kind) ? "items" : "options")
                        .size();
                // A notice such as Forge's "AI can't play these cards well" takes no option (max 0).
                int[] picks = new int
                        ["order".equals(kind)
                                ? n
                                : Math.min(1, first.path("request").path("max").asInt(1))];
                for (int i = 0; i < picks.length; i++) {
                    picks[i] = i;
                }
                scenario.choose(first, picks);
                first = scenario.await(m -> "request".equals(m.path("type").asText())
                        || ("prompt".equals(m.path("type").asText())
                                && m.path("priority").asBoolean()));
            }
            scenario.settle();
            return scenario;
        } catch (Throwable e) {
            scenario.close();
            throw e;
        }
    }

    // ------------------------------------------------------------------ reading

    JsonNode state() {
        return bot.lastState();
    }

    JsonNode me() {
        return player(true);
    }

    JsonNode opponent() {
        return player(false);
    }

    private JsonNode player(boolean you) {
        JsonNode s = state();
        for (JsonNode p : s.path("players")) {
            if ((p.path("id").asInt() == s.path("youId").asInt()) == you) {
                return p;
            }
        }
        throw new AssertionError("no such player in " + s);
    }

    /** Id of the first visible card with this name (hand, battlefield, graveyard, exile, command of both players). */
    int card(String cardName) {
        for (JsonNode p : state().path("players")) {
            for (String zone : List.of("hand", "battlefield", "graveyard", "exile", "command")) {
                for (JsonNode c : p.path(zone)) {
                    if (cardName.equals(c.path("name").asText())) {
                        return c.path("id").asInt();
                    }
                }
            }
        }
        throw new AssertionError("no visible card " + cardName + " in " + state());
    }

    /** Forge's game behind the bot's seat, to look at or to add to it (e.g. a log line) from the test. */
    Game game() throws InterruptedException {
        return controller().getGame();
    }

    /** Forge's controller of the bot's seat, to press Forge's own buttons past the gateway. */
    PlayerControllerHuman controller() throws InterruptedException {
        String token = bot.await("joined", m -> true, WAIT).path("token").asText();
        return ForgeAccess.human(server, token);
    }

    /** Names of the cards in one zone of a player ("hand", "battlefield", ...). */
    static List<String> names(JsonNode player, String zone) {
        List<String> out = new ArrayList<>();
        player.path(zone).forEach(c -> out.add(c.path("name").asText()));
        return out;
    }

    /** How many untapped cards with this name a player has on the battlefield. */
    static int untapped(JsonNode player, String cardName) {
        int n = 0;
        for (JsonNode c : player.path("battlefield")) {
            if (cardName.equals(c.path("name").asText()) && !c.path("tapped").asBoolean()) {
                n++;
            }
        }
        return n;
    }

    /** Whether a selection offers this card (cardIds: the cards Forge lets the player click for this prompt). */
    static boolean offers(JsonNode selection, int cardId) {
        for (JsonNode id : selection.path("cardIds")) {
            if (id.asInt() == cardId) {
                return true;
            }
        }
        return false;
    }

    static boolean containsPlayer(JsonNode targets, int playerId) {
        return containsRef(targets, "player", playerId);
    }

    private static boolean containsRef(JsonNode targets, String kind, int id) {
        for (JsonNode t : targets) {
            if (kind.equals(t.path("kind").asText()) && t.path("id").asInt() == id) {
                return true;
            }
        }
        return false;
    }

    // ------------------------------------------------------------------ acting

    void click(int cardId) {
        act("{\"kind\":\"selectCard\",\"cardId\":" + cardId + "}");
    }

    void clickPlayer(int playerId) {
        act("{\"kind\":\"selectPlayer\",\"playerId\":" + playerId + "}");
    }

    void clickStackItem(int stackId) {
        act("{\"kind\":\"selectStackItem\",\"stackId\":" + stackId + "}");
    }

    void ok() {
        act("{\"kind\":\"ok\"}");
    }

    void cancel() {
        act("{\"kind\":\"cancel\"}");
    }

    void act(String action) {
        mark = bot.received.size();
        bot.send("{\"type\":\"action\",\"action\":" + action + "}");
    }

    /** Answers a request; value is the reply value as JSON, e.g. {"kind":"indices","indices":[0]}. */
    void reply(JsonNode request, String value) {
        mark = bot.received.size();
        bot.send(
                "{\"type\":\"reply\",\"requestId\":" + request.path("requestId").asInt() + ",\"value\":" + value + "}");
    }

    void choose(JsonNode request, int... indices) {
        StringBuilder list = new StringBuilder();
        for (int i : indices) {
            list.append(list.length() == 0 ? "" : ",").append(i);
        }
        reply(request, "{\"kind\":\"indices\",\"indices\":[" + list + "]}");
    }

    void confirm(JsonNode request, boolean yes) {
        reply(request, "{\"kind\":\"confirm\",\"yes\":" + yes + "}");
    }

    /** Index of the option whose label contains this text. */
    static int option(JsonNode request, String text) {
        JsonNode options = request.path("request").path("options");
        for (int i = 0; i < options.size(); i++) {
            if (options.get(i).path("label").asText().contains(text)) {
                return i;
            }
        }
        throw new AssertionError("no option with '" + text + "' in " + request);
    }

    /**
     * After a spell went to the stack: pays with Auto if Forge asks for mana, then passes priority until the stack
     * is empty again (the AI passes too, it has nothing to respond with in these files).
     */
    JsonNode payAndResolve() throws InterruptedException {
        JsonNode buttons = await("buttons", m -> m.path("okEnabled").asBoolean());
        if (buttons.path("autoPay").asBoolean()
                || buttons.path("okLabel").asText().contains("Auto")) {
            ok();
        }
        return passUntilStackEmpty();
    }

    /**
     * Passes priority while something is on the stack. Returns the first request (a question while something
     * resolves), the first prompt without priority (e.g. a "may" trigger or "select a card"), or the first prompt with
     * priority and an empty stack.
     */
    JsonNode passUntilStackEmpty() throws InterruptedException {
        for (int i = 0; i < 10; i++) {
            // A payment prompt may still arrive after OK (Auto) was pressed: messages of one moment come in no
            // fixed order. It is no question for the test.
            JsonNode next = await(m -> ("prompt".equals(m.path("type").asText())
                            && !m.path("text").asText().contains("Pay Mana Cost"))
                    || "request".equals(m.path("type").asText()));
            if (next.path("priority").asBoolean() && !next.path("text").asText().contains("Stack: Empty")) {
                await("buttons", m -> m.path("okEnabled").asBoolean());
                ok();
                continue;
            }
            settle();
            return next;
        }
        fail("the stack did not empty: " + bot.tail());
        return null;
    }

    /** Passes priority (OK at each prompt with priority) until a state matches, e.g. through combat steps. */
    JsonNode passUntil(Predicate<JsonNode> condition) throws InterruptedException {
        for (int i = 0; i < 10; i++) {
            JsonNode next = await(m -> ("state".equals(m.path("type").asText()) && condition.test(m.path("state")))
                    || ("prompt".equals(m.path("type").asText())
                            && m.path("priority").asBoolean()));
            if ("state".equals(next.path("type").asText())) {
                settle();
                return next.path("state");
            }
            await("buttons", m -> m.path("okEnabled").asBoolean());
            ok();
        }
        fail("the state was not reached: " + bot.tail());
        return null;
    }

    /**
     * The connection drops without a goodbye; a new connection takes the seat back with the session token. From
     * now on the test reads only what the new connection receives.
     */
    void reconnect() throws Exception {
        String token = bot.await("joined", m -> true, WAIT).path("token").asText();
        bot.abort();
        earlier.add(bot);
        TestClient again = TestClient.connect(port);
        again.msg("type", "resume", "token", token);
        bot = again;
        mark = 0;
    }

    /** The connection drops without a goodbye and nobody comes back (reconnect() for a player who does). */
    void drop() {
        bot.abort();
        dropped = true;
    }

    /**
     * A spectator comes in while the game runs (phase 051). Its problems(...) compare what it saw with the bot's view;
     * its connection is closed and its messages written with the scenario.
     */
    FuzzSpectator watch() throws Exception {
        String code = bot.await("joined", m -> true, WAIT).path("roomCode").asText();
        FuzzSpectator spectator = FuzzSpectator.watch(port, code);
        spectators.add(spectator);
        return spectator;
    }

    // ------------------------------------------------------------------ waiting

    /**
     * Waits until the gateway has sent nothing for 300 ms (at most WAIT): Forge sends the prompt, selection, buttons
     * and states of one moment in no fixed order, so a test reads the state only once they are all there.
     */
    void settle() throws InterruptedException {
        long until = System.nanoTime() + WAIT.toNanos();
        int seen = bot.received.size();
        long quietSince = System.nanoTime();
        while (System.nanoTime() - quietSince < 300_000_000L && System.nanoTime() < until) {
            Thread.sleep(20);
            if (bot.received.size() != seen) {
                seen = bot.received.size();
                quietSince = System.nanoTime();
            }
        }
    }

    /**
     * Every message of this type the bot got so far, also before the last action: for messages that come somewhere
     * in the middle of a helper such as payAndResolve (a die rolled while a spell resolves).
     */
    List<JsonNode> receivedOfType(String type) {
        synchronized (bot.received) {
            return bot.received.stream()
                    .filter(m -> type.equals(m.path("type").asText()))
                    .toList();
        }
    }

    /** The first message of this type after the last action that matches. */
    JsonNode await(String type, Predicate<JsonNode> condition) throws InterruptedException {
        return await(m -> type.equals(m.path("type").asText()) && condition.test(m));
    }

    /** The first message after the last action that matches. */
    JsonNode await(Predicate<JsonNode> condition) throws InterruptedException {
        long until = System.nanoTime() + WAIT.toNanos();
        while (System.nanoTime() < until) {
            synchronized (bot.received) {
                for (int i = mark; i < bot.received.size(); i++) {
                    JsonNode m = bot.received.get(i);
                    if (condition.test(m)) {
                        return m;
                    }
                }
            }
            Thread.sleep(20);
        }
        fail("nothing expected after the last action (" + name + "); last messages:\n" + bot.tail());
        return null;
    }

    JsonNode awaitRequest(String kind) throws InterruptedException {
        return await("request", m -> kind.equals(m.path("request").path("kind").asText()));
    }

    JsonNode awaitPrompt(String text) throws InterruptedException {
        return await("prompt", m -> m.path("text").asText().contains(text));
    }

    /** Waits until a state after the last action matches (also the current one, if it came after it). */
    JsonNode awaitState(Predicate<JsonNode> condition) throws InterruptedException {
        return await("state", m -> condition.test(m.path("state"))).path("state");
    }

    /**
     * Asserts that Forge reported no crash since the start. Forge catches an exception on its game thread and only
     * reports it: the game is dead then, but the board the browser shows still looks fine.
     */
    void assertNoCrash() {
        assertEquals(crashesBefore, HeadlessGuiBase.bugReportCount(), "Forge reported a crash, see the output");
    }

    /** Asserts that no request came after the last action within the given time. */
    void assertNoRequest(Duration within) throws InterruptedException {
        Thread.sleep(within.toMillis());
        synchronized (bot.received) {
            for (int i = mark; i < bot.received.size(); i++) {
                assertTrue(
                        !"request".equals(bot.received.get(i).path("type").asText()),
                        "unexpected request " + bot.received.get(i));
            }
        }
    }

    @Override
    public void close() throws Exception {
        try {
            if (!dropped) {
                bot.close();
            }
            List<JsonNode> all = new ArrayList<>();
            for (TestClient c : earlier) {
                synchronized (c.received) {
                    all.addAll(c.received);
                }
            }
            synchronized (bot.received) {
                all.addAll(bot.received);
            }
            for (FuzzSpectator spectator : spectators) {
                spectator.close();
                synchronized (spectator.client.received) {
                    all.addAll(spectator.client.received);
                }
            }
            Files.writeString(
                    Path.of("target", "scenario-" + name + "-" + TRANSCRIPTS.incrementAndGet() + ".jsonl"),
                    all.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
        } finally {
            server.stop();
        }
    }
}
