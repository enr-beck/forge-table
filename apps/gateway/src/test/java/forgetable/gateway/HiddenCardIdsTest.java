package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInfo;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 087: a card a player may not identify comes with a substitute number instead of Forge's id, because Forge's id
 * stays the same in every zone. Alex has the cards, Sam (the opponent) and a spectator watch; each test starts from a
 * state file in which "human" is Alex's seat and "ai" is Sam's.
 */
@ExtendWith(TestSeed.class)
class HiddenCardIdsTest {

    private static final Duration WAIT = Duration.ofSeconds(20);

    private GatewayServer server;
    private int port;
    private TestClient alex;
    private TestClient sam;
    private TestClient watcher;
    /** Every connection of the test, for the transcript and to close them. */
    private final List<TestClient> all = new ArrayList<>();

    @AfterEach
    void stop(TestInfo test) throws Exception {
        for (int i = 0; i < all.size(); i++) {
            Files.writeString(
                    Path.of("target", test.getTestMethod().orElseThrow().getName() + "-" + i + ".jsonl"),
                    List.copyOf(all.get(i).received).stream()
                            .map(JsonNode::toString)
                            .collect(Collectors.joining("\n")));
        }
        for (TestClient c : all) {
            try {
                c.close();
            } catch (RuntimeException e) {
                // dropped on purpose by the reconnect test
            }
        }
        if (server != null) {
            server.stop();
        }
    }

    /**
     * Everybody has seen Battering Craghorn; it goes back to the hand and is cast face down. From the click on, its id
     * is in no message to Sam or the spectator, while Alex keeps it. A reconnect brings the same number, and turning
     * the creature face up the real id.
     */
    @Test
    void aMorphSeenBeforeIsNotRecognisedByItsId() throws Exception {
        start("hidden-ids");
        int real = card(alex, "battlefield", c -> named(c, "Battering Craghorn"));
        assertEquals(real, card(sam, "battlefield", c -> named(c, "Battering Craghorn")), "open: the real id");

        click(alex, card(alex, "hand", c -> named(c, "Unsummon")));
        waitFor(() -> offers(alex, real), "Unsummon offers the creature");
        click(alex, real);
        pay(alex);
        resolveStack(alex);
        waitFor(() -> find(alex, "hand", c -> id(c) == real) != null, "back in the hand");
        settle();

        int samBefore = sam.received.size();
        int watcherBefore = watcher.received.size();
        alex.preferredOption = "face down";
        click(alex, real);
        answerMenu(alex);
        pay(alex);
        resolveStack(alex);
        waitFor(() -> find(sam, "battlefield", HiddenCardIdsTest::faceDown) != null, "the face-down creature");
        settle();

        assertEquals(real, card(alex, "battlefield", HiddenCardIdsTest::faceDown), "Alex may look at it");
        assertNoTraceOf(real, sam, samBefore);
        assertNoTraceOf(real, watcher, watcherBefore);
        int forSam = card(sam, "battlefield", HiddenCardIdsTest::faceDown);
        assertTrue(forSam < 0, "a substitute, told apart from Forge's ids: " + forSam);

        reconnectSam();
        assertEquals(forSam, card(sam, "battlefield", HiddenCardIdsTest::faceDown), "the same after a reconnect");
        assertNoTraceOf(real, sam, 0); // not even in the older lines of the log, which come again

        click(alex, real); // the morph ability: {1}{R}{R}
        answerMenu(alex);
        pay(alex);
        waitFor(() -> find(sam, "battlefield", c -> named(c, "Battering Craghorn")) != null, "turned face up");
        settle();
        assertEquals(real, card(sam, "battlefield", c -> named(c, "Battering Craghorn")), "open again: the real id");
        assertEquals(real, card(watcher, "battlefield", c -> named(c, "Battering Craghorn")), "for spectators too");
    }

    /**
     * Sam blocks, targets and is told about face-down creatures by their numbers; the real id is refused like any
     * unknown one. Turned face up in the middle of it, the creature has its real id everywhere.
     */
    @Test
    void faceDownCreaturesFightAndAreTargetedByTheirNumbers() throws Exception {
        start("hidden-ids-combat");
        int craghorn = card(alex, "battlefield", HiddenCardIdsTest::faceDown);
        int bears = card(alex, "battlefield", c -> named(c, "Grizzly Bears"));
        int commando = card(sam, "battlefield", HiddenCardIdsTest::faceDown);
        int craghornForSam = opponentsFaceDown(sam);
        int commandoForAlex = opponentsFaceDown(alex);
        int shock = card(sam, "hand", c -> named(c, "Shock"));
        assertTrue(craghornForSam < 0 && commandoForAlex < 0, craghornForSam + ", " + commandoForAlex);

        sam.autoPlay = false;
        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"setPhaseStops\",\"ownTurn\":[],"
                + "\"opponentTurn\":[\"COMBAT_DECLARE_BLOCKERS\"]}}");
        settle();
        ok(alex); // to combat
        passUntil(alex, () -> last(alex, "buttons").path("attack").asBoolean(), "Alex declares attackers");
        click(alex, bears);
        click(alex, craghorn);
        waitFor(() -> state(alex).path("combat").path("attackers").size() == 2, "two attackers");
        ok(alex);
        passUntil(null, () -> last(sam, "buttons").path("block").asBoolean(), "Sam declares blockers");
        settle();

        int errors = sam.ofType("error").size();
        click(sam, craghorn);
        waitFor(() -> sam.ofType("error").size() > errors, "the real id is refused");
        click(sam, 987654);
        waitFor(() -> sam.ofType("error").size() > errors + 1, "an id nobody has is refused");
        List<JsonNode> refused = sam.ofType("error");
        assertEquals(
                refused.get(errors).toString().replace("" + craghorn, "N"),
                refused.get(errors + 1).toString().replace("987654", "N"),
                "both are the same to Sam");

        click(sam, craghornForSam); // the attacker to block
        settle();
        click(sam, commando);
        waitFor(() -> blockers(sam, craghornForSam).equals(List.of(commando)), "Sam's block in Sam's state");
        ok(sam);
        waitFor(() -> blockers(alex, craghorn).equals(List.of(commandoForAlex)), "the block in Alex's state");

        // Alex passes, Sam shocks the attacker before damage.
        passUntil(
                alex, () -> last(sam, "prompt").path("priority").asBoolean() && canPlay(sam, shock), "Sam's priority");
        click(sam, shock);
        waitFor(() -> offers(sam, craghornForSam), "Shock offers the face-down creature");
        assertFalse(offers(sam, craghorn), "never by its real id");
        click(sam, craghornForSam);
        pay(sam);
        waitFor(() -> target(sam) == craghornForSam && target(alex) == craghorn, "the target, to each by their number");
        settle();
        assertNoTraceOf(craghorn, sam, 0);
        assertNoTraceOf(craghorn, watcher, 0);
        assertNoTraceOf(commando, alex, 0);
        assertNoTraceOf(commando, watcher, 0);

        ok(sam); // passes priority, so that Alex may respond
        settle();
        click(alex, craghorn);
        answerMenu(alex);
        pay(alex);
        waitFor(() -> find(sam, "battlefield", c -> named(c, "Battering Craghorn")) != null, "turned face up");
        settle();
        assertEquals(craghorn, card(sam, "battlefield", c -> named(c, "Battering Craghorn")));
        assertEquals(List.of(commando), blockers(sam, craghorn), "combat follows");
        assertEquals(craghorn, target(sam), "the target follows");
        assertFalse(state(sam).toString().contains("" + craghornForSam), "the old number is gone");
    }

    /**
     * Bane Alley Broker exiles face down; only its controller may look. The same card exiled twice has another number
     * the second time, and its real id reaches neither Sam nor the spectator while it lies there.
     */
    @Test
    void aCardExiledFaceDownTwiceHasTwoNumbers() throws Exception {
        start("hidden-ids-exile");
        int dragon = card(alex, "exile", HiddenCardIdsTest::faceDown);
        assertEquals(
                "Shivan Dragon",
                find(alex, "exile", c -> true).path("otherFace").path("name").asText());
        int first = card(sam, "exile", c -> true);
        assertTrue(first < 0, "" + first);
        assertTrue(card(watcher, "exile", c -> true) < 0);
        JsonNode holder = find(sam, "battlefield", c -> !c.path("exiledCardIds").isEmpty());
        assertEquals(first, holder.path("exiledCardIds").get(0).asInt(), "the Broker points to the same number");
        assertEquals(
                dragon,
                find(alex, "battlefield", c -> !c.path("exiledCardIds").isEmpty())
                        .path("exiledCardIds")
                        .get(0)
                        .asInt());

        settle();
        assertNoTraceOf(dragon, sam, 0);
        assertNoTraceOf(dragon, watcher, 0);

        int firstBroker = id(holder);
        click(alex, firstBroker); // {U}{B}, {T}: return the card
        alex.preferredOption = "Return";
        answerMenu(alex);
        pay(alex);
        resolveStack(alex); // the only card there, so Forge does not ask which one
        waitFor(() -> find(alex, "hand", c -> id(c) == dragon) != null, "the card is back in the hand");
        settle();
        // On the way to the hand Forge reveals the card to all, so Sam knows its id now: the case a new number is for.
        int samSaw = sam.received.size();
        int watcherSaw = watcher.received.size();
        alex.preferredOption = "Draw";
        click(alex, card(alex, "battlefield", c -> named(c, "Bane Alley Broker") && id(c) != firstBroker));
        answerMenu(alex);
        chooseCard(alex, dragon);
        waitFor(() -> find(sam, "exile", c -> true) != null, "exiled again");
        settle();

        assertEquals(dragon, card(alex, "exile", c -> true));
        int second = card(sam, "exile", c -> true);
        assertTrue(second < 0, "" + second);
        assertNotEquals(first, second, "hidden again: a new number");
        assertNoTraceOf(dragon, sam, samSaw);
        assertNoTraceOf(dragon, watcher, watcherSaw);
    }

    // ------------------------------------------------------------------ the table

    private void start(String scenario) throws Exception {
        server = GameHarness.startServer(GameHarness.settings(120).withStartState(Scenario.file(scenario)));
        port = server.start("127.0.0.1", 0);
        alex = connect();
        sam = connect();
        watcher = connect();
        alex.msg(
                "type",
                "createRoom",
                "playerName",
                "Alex",
                "opponent",
                "human",
                "aiDeck",
                null,
                "aiLevel",
                null,
                "mode",
                "constructed",
                "seats",
                null);
        String code = alex.await("joined", m -> true, WAIT).path("roomCode").asText();
        sam.msg("type", "joinRoom", "code", code, "playerName", "Sam");
        sam.await("joined", m -> true, WAIT);
        watcher.msg("type", "watchRoom", "code", code, "playerName", "Watcher");
        watcher.await("watching", m -> true, WAIT);
        for (TestClient c : List.of(alex, sam)) {
            c.msg("type", "setDeck", "deck", "60 Island\n"); // the state file replaces every zone
            c.await("deckResult", m -> m.path("ok").asBoolean(), WAIT);
        }
        sam.autoPlay = true; // passes priority
        alex.msg("type", "setReady", "ready", true);
        sam.msg("type", "setReady", "ready", true);
        waitFor(() -> last(alex, "prompt").path("priority").asBoolean(), "Alex's first priority");
        settle();
    }

    private TestClient connect() throws Exception {
        TestClient c = TestClient.connect(port);
        all.add(c);
        return c;
    }

    private void reconnectSam() throws Exception {
        String token = sam.await("joined", m -> true, WAIT).path("token").asText();
        sam.abort();
        sam = connect();
        sam.autoPlay = true;
        sam.msg("type", "resume", "token", token);
        waitFor(() -> sam.lastState() != null, "the state after the reconnect");
        settle();
    }

    /** Waits until nobody has got a message for 300 ms, see Scenario.settle. */
    private void settle() throws InterruptedException {
        int seen = -1;
        for (int i = 0; i < 60; i++) {
            int now = all.stream().mapToInt(c -> c.received.size()).sum();
            if (now == seen) {
                return;
            }
            seen = now;
            Thread.sleep(300);
        }
    }

    private void waitFor(Supplier<Boolean> condition, String what) throws InterruptedException {
        long until = System.nanoTime() + WAIT.toNanos();
        while (System.nanoTime() < until) {
            if (condition.get()) {
                return;
            }
            Thread.sleep(20);
        }
        throw new AssertionError(
                "not reached: " + what + "\nAlex: " + alex.tail() + "\nSam: " + sam.tail() + "\n" + watcher.tail());
    }

    /** This client (null = whoever has priority) passes priority with OK until the condition holds. */
    private void passUntil(TestClient client, Supplier<Boolean> condition, String what) throws InterruptedException {
        for (int i = 0; i < 6 && !condition.get(); i++) {
            settle();
            for (TestClient c : client == null ? List.of(alex, sam) : List.of(client)) {
                if (!condition.get() && last(c, "prompt").path("priority").asBoolean()) {
                    ok(c);
                    settle();
                }
            }
        }
        waitFor(condition, what);
    }

    // ------------------------------------------------------------------ acting

    private static void click(TestClient client, int cardId) {
        client.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + cardId + "}}");
    }

    private static void ok(TestClient client) {
        client.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
    }

    /** Pays with Auto once Forge asks for the mana. */
    private void pay(TestClient client) throws InterruptedException {
        waitFor(() -> last(client, "buttons").path("okLabel").asText().equals("Auto"), "the payment");
        settle();
        ok(client);
    }

    /** Passes priority until the stack is empty (the other player passes by itself). */
    private void resolveStack(TestClient client) throws InterruptedException {
        settle();
        passUntil(client, () -> state(client).path("stack").isEmpty(), "an empty stack");
        settle();
    }

    /** Which ability or way to cast it? The option with client.preferredOption, or none if Forge does not ask. */
    private void answerMenu(TestClient client) throws InterruptedException {
        settle();
        List<JsonNode> requests = client.ofType("request");
        JsonNode m = requests.isEmpty() ? null : requests.get(requests.size() - 1);
        if (m == null
                || answered.contains(m)
                || !"choose".equals(m.path("request").path("kind").asText())) {
            return;
        }
        answered.add(m);
        int index = client.preferredOption == null ? 0 : Scenario.option(m, client.preferredOption);
        reply(client, m, index);
    }

    private final List<JsonNode> answered = new ArrayList<>();

    /** Picks this card, whether Forge asks for a click or with a list; pays and passes on the way if needed. */
    private void chooseCard(TestClient client, int cardId) throws InterruptedException {
        for (int i = 0; i < 8; i++) {
            settle();
            List<JsonNode> requests = client.ofType("request");
            JsonNode m = requests.isEmpty() ? null : requests.get(requests.size() - 1);
            if (m != null && !answered.contains(m)) {
                JsonNode options = m.path("request").path("options");
                for (int o = 0; o < options.size(); o++) {
                    if (options.get(o).path("ref").path("id").asInt() == cardId) {
                        answered.add(m);
                        reply(client, m, o);
                        return;
                    }
                }
            }
            if (offers(client, cardId)) {
                click(client, cardId);
                settle();
                if (last(client, "buttons").path("okEnabled").asBoolean()
                        && !last(client, "prompt").path("priority").asBoolean()) {
                    ok(client);
                }
                return;
            }
            ok(client);
        }
        throw new AssertionError("no choice with card " + cardId + ": " + client.tail());
    }

    private static void reply(TestClient client, JsonNode request, int index) {
        client.send("{\"type\":\"reply\",\"requestId\":"
                + request.path("requestId").asInt() + ",\"value\":{\"kind\":\"indices\",\"indices\":[" + index + "]}}");
    }

    // ------------------------------------------------------------------ reading

    private static JsonNode last(TestClient client, String type) {
        List<JsonNode> messages = client.ofType(type);
        return messages.isEmpty() ? TestClient.JSON.createObjectNode() : messages.get(messages.size() - 1);
    }

    private static JsonNode state(TestClient client) {
        JsonNode state = client.lastState();
        return state == null ? TestClient.JSON.createObjectNode() : state;
    }

    /** The first matching card of any player in this zone, the client's own cards first; null if there is none. */
    private static JsonNode find(TestClient client, String zone, Predicate<JsonNode> which) {
        JsonNode state = state(client);
        for (boolean own : new boolean[] {true, false}) {
            for (JsonNode p : state.path("players")) {
                if (p.path("id").equals(state.path("youId")) == own) {
                    for (JsonNode c : p.path(zone)) {
                        if (which.test(c)) {
                            return c;
                        }
                    }
                }
            }
        }
        return null;
    }

    private static int card(TestClient client, String zone, Predicate<JsonNode> which) {
        JsonNode c = find(client, zone, which);
        if (c == null) {
            throw new AssertionError("no such card in " + zone + ": " + state(client));
        }
        return id(c);
    }

    private static int opponentsFaceDown(TestClient client) {
        int you = state(client).path("youId").asInt();
        return card(
                client,
                "battlefield",
                c -> faceDown(c) && c.path("controllerId").asInt() != you);
    }

    private static int id(JsonNode card) {
        return card.path("id").asInt();
    }

    private static boolean named(JsonNode card, String name) {
        return name.equals(card.path("name").asText());
    }

    private static boolean faceDown(JsonNode card) {
        return card.path("faceDown").asBoolean();
    }

    private static boolean offers(TestClient client, int cardId) {
        return Scenario.offers(last(client, "selection"), cardId);
    }

    private static boolean canPlay(TestClient client, int cardId) {
        for (JsonNode id : last(client, "selection").path("actionableIds")) {
            if (id.asInt() == cardId) {
                return true;
            }
        }
        return false;
    }

    private static List<Integer> blockers(TestClient client, int attackerId) {
        List<Integer> out = new ArrayList<>();
        for (JsonNode a : state(client).path("combat").path("attackers")) {
            if (a.path("attackerId").asInt() == attackerId) {
                a.path("blockerIds").forEach(b -> out.add(b.asInt()));
            }
        }
        return out;
    }

    /** The card the item on top of the stack targets, 0 = none. */
    private static int target(TestClient client) {
        return state(client)
                .path("stack")
                .path(0)
                .path("targets")
                .path(0)
                .path("id")
                .asInt();
    }

    /** No message from this index on has the card's id, neither in a field nor as "(57)" in a text. */
    private static void assertNoTraceOf(int cardId, TestClient client, int from) {
        for (JsonNode m : List.copyOf(client.received).subList(from, client.received.size())) {
            String type = m.path("type").asText();
            if (!type.equals("_sent") && !type.equals("error")) {
                assertFalse(MessageChecks.mentionsCard(m, cardId), "card " + cardId + " recognisable in " + m);
            }
        }
    }
}
