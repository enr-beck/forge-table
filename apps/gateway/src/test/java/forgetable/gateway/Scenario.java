package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * A game that starts from a Forge game-state file (src/test/resources/scenarios/NAME.txt, the format of Forge's
 * puzzles) instead of shuffled decks: the bot is "human" in the file (seat 0), the AI is "ai". The bot does nothing by
 * itself; the test clicks and answers, and waits for what the gateway sends after its last action.
 * On close the transcript goes to target/scenario-NAME.jsonl (one message per line).
 */
final class Scenario implements AutoCloseable {

    static final Duration WAIT = Duration.ofSeconds(20);

    final String name;
    final TestClient bot;
    private final GatewayServer server;
    /** Messages before this index came before the test's last action; await looks only after it. */
    private int mark;

    private Scenario(String name, GatewayServer server, TestClient bot) {
        this.name = name;
        this.server = server;
        this.bot = bot;
    }

    static Path file(String name) {
        return Path.of("src/test/resources/scenarios", name + ".txt").toAbsolutePath();
    }

    /** Starts the game from the state file and waits until the bot has priority with the state applied. */
    static Scenario start(String name) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120).withStartState(file(name)));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        Scenario scenario = new Scenario(name, server, bot);
        try {
            bot.msg("type", "createRoom", "playerName", "Bot", "opponent", "ai", "aiDeck", null, "aiLevel", null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            // Any legal deck: the state file replaces every zone.
            bot.msg("type", "setDeck", "deck", "60 Island\n");
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.msg("type", "setReady", "ready", true);
            // The first prompt with priority comes after the state file was applied (Forge's start-game hook).
            bot.await("prompt", m -> m.path("priority").asBoolean(), WAIT);
            Thread.sleep(200); // its selection and buttons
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
     * Passes priority while something is on the stack. Returns at the first prompt with priority and an empty
     * stack, or at the first prompt without priority (a question for the test, e.g. a "may" trigger).
     */
    JsonNode passUntilStackEmpty() throws InterruptedException {
        for (int i = 0; i < 10; i++) {
            JsonNode prompt = await("prompt", m -> true);
            if (prompt.path("priority").asBoolean()
                    && !prompt.path("text").asText().contains("Stack: Empty")) {
                await("buttons", m -> m.path("okEnabled").asBoolean());
                ok();
                continue;
            }
            Thread.sleep(200); // the selection and buttons of this prompt
            return prompt;
        }
        fail("the stack did not empty: " + bot.tail());
        return null;
    }

    // ------------------------------------------------------------------ waiting

    /** The first message of this type after the last action that matches. */
    JsonNode await(String type, Predicate<JsonNode> condition) throws InterruptedException {
        long until = System.nanoTime() + WAIT.toNanos();
        while (System.nanoTime() < until) {
            synchronized (bot.received) {
                for (int i = mark; i < bot.received.size(); i++) {
                    JsonNode m = bot.received.get(i);
                    if (type.equals(m.path("type").asText()) && condition.test(m)) {
                        return m;
                    }
                }
            }
            Thread.sleep(20);
        }
        fail("no " + type + " after the last action (" + name + "); last messages:\n" + bot.tail());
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
            bot.close();
            synchronized (bot.received) {
                Files.writeString(
                        Path.of("target", "scenario-" + name + ".jsonl"),
                        bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
            }
        } finally {
            server.stop();
        }
    }
}
