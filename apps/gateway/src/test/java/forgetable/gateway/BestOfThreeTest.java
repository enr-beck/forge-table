package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.game.player.RegisteredPlayer;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;
import java.util.StringJoiner;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 012: matches of a sealed pod as Forge matches of up to three games, through the real gateway.
 * The bot concedes each game quickly, so a match is short: score after every game, "next game",
 * Forge's sideboard question between games, the result in the pod's standings, a fresh deck for every
 * match, and quitting a match by leaving the room.
 */
@ExtendWith(TestSeed.class)
class BestOfThreeTest {

    private static final Duration SHORT = Duration.ofSeconds(10);
    private static final Duration GAME = Duration.ofSeconds(120);
    private static final String CONCEDE = "{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}";
    private static final String NEXT_GAME = "{\"type\":\"action\",\"action\":{\"kind\":\"nextGame\"}}";

    private GatewayServer server;
    private int port;

    @BeforeEach
    void start() {
        server = GameHarness.startServer(GameHarness.settings(2));
        port = server.start("127.0.0.1", 0);
    }

    @AfterEach
    void stop() {
        server.stop();
    }

    /** Alex opens a two-seat sealed pod, best of three; seat 1 becomes the AI. Alex builds a 40-card deck. */
    private TestClient sealedPodWithDeck() throws Exception {
        TestClient alex = TestClient.connect(port);
        alex.msg(
                "type",
                "createDraft",
                "playerName",
                "Alex",
                "format",
                "sealed",
                "bestOf",
                3,
                "setCode",
                null,
                "seed",
                "B03",
                "seats",
                2,
                "setMode",
                null,
                "setCodes",
                null);
        alex.await("draftJoined", m -> true, SHORT);
        alex.msg("type", "startDraft");
        JsonNode pod =
                alex.await("draft", m -> "building".equals(m.path("phase").asText()), SHORT);
        assertEquals("sealed", pod.path("format").asText());
        assertEquals(3, pod.path("bestOf").asInt());
        alex.await("draftPool", m -> true, SHORT);
        StringJoiner main = new StringJoiner(",");
        for (int i = 0; i < 23; i++) {
            main.add(Integer.toString(i));
        }
        alex.send("{\"type\":\"submitDraftDeck\",\"main\":[" + main + "],\"lands\":[4,4,3,3,3]}");
        alex.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
        return alex;
    }

    /** Starts a match against the AI seat and waits until its first game is past the mulligans. */
    private static void playAi(TestClient alex) throws InterruptedException {
        Set<JsonNode> before = identitySet(alex.ofType("joined"));
        alex.autoPlay = true;
        alex.msg("type", "chooseOpponent", "seat", 1);
        alex.await("joined", m -> !before.contains(m), SHORT);
        awaitNewState(alex);
    }

    /** A state Alex had not received before this call, with the game past the mulligans. */
    private static void awaitNewState(TestClient alex) throws InterruptedException {
        Set<JsonNode> old = identitySet(alex.ofType("state"));
        alex.await(
                "state",
                m -> !old.contains(m)
                        && m.path("state").path("turn").asInt() >= 1
                        && !m.path("state").path("gameOver").asBoolean(),
                GAME);
    }

    private static Set<JsonNode> identitySet(List<JsonNode> nodes) {
        Set<JsonNode> set = Collections.newSetFromMap(new IdentityHashMap<>());
        set.addAll(nodes);
        return set;
    }

    /** Concedes the running game and returns the gameOver of game number `game` of the match. */
    private static JsonNode concedeGame(TestClient alex, int game) throws InterruptedException {
        alex.send(CONCEDE);
        JsonNode over = alex.await("gameOver", m -> m.path("match").path("game").asInt() == game, GAME);
        alex.autoPlay = false; // nothing to answer between games; the bot would report a stall
        return over;
    }

    /** "Next game", then Forge's sideboard question; returns the request. */
    private static JsonNode nextGameSideboard(TestClient alex) throws InterruptedException {
        Set<JsonNode> old = identitySet(alex.ofType("request"));
        alex.send(NEXT_GAME);
        return alex.await(
                "request",
                m -> !old.contains(m)
                        && "sideboard".equals(m.path("request").path("kind").asText()),
                GAME);
    }

    /** The deck of Forge's AI in the running match. */
    private Deck aiDeck(TestClient alex) {
        List<JsonNode> joined = alex.ofType("joined");
        String token = joined.get(joined.size() - 1).path("token").asText();
        for (RegisteredPlayer p :
                ForgeAccess.human(server, token).getGame().getMatch().getPlayers()) {
            if (p.getPlayer().getName().equals("AI 1")) {
                return p.getDeck();
            }
        }
        throw new AssertionError("no AI in this match");
    }

    /** Everything Forge's log said about sideboarding. */
    private static List<String> sideboardLog(TestClient alex) {
        List<String> out = new ArrayList<>();
        for (JsonNode message : alex.ofType("gameLog")) {
            for (JsonNode entry : message.path("entries")) {
                if ("sideboard".equals(entry.path("kind").asText())) {
                    out.add(entry.path("text").asText());
                }
            }
        }
        return out;
    }

    private static List<String> names(JsonNode cards) {
        List<String> out = new ArrayList<>();
        for (JsonNode c : cards) {
            out.add(c.path("name").asText());
        }
        Collections.sort(out);
        return out;
    }

    @Test
    void matchOfThreeWithSideboardingAndStandings() throws Exception {
        TestClient alex = sealedPodWithDeck();
        playAi(alex);

        JsonNode first = concedeGame(alex, 1);
        JsonNode match = first.path("match");
        assertEquals("AI 1", first.path("winner").asText());
        assertEquals(3, match.path("bestOf").asInt());
        assertFalse(match.path("over").asBoolean());
        assertTrue(match.path("winner").isNull());
        assertEquals(2, match.path("scores").size());

        // Between games: Forge asks for the deck of the next game. Swap one main deck card for a sideboard card.
        JsonNode request = nextGameSideboard(alex);
        JsonNode sb = request.path("request");
        int mainSize = sb.path("main").size();
        int sideSize = sb.path("sideboard").size();
        assertEquals(40, mainSize);
        assertTrue(sideSize > 0, "the rest of the pool is the sideboard");
        List<String> side = names(sb.path("sideboard"));
        for (String land : List.of("Plains", "Island", "Swamp", "Mountain", "Forest")) {
            assertTrue(side.stream().filter(land::equals).count() >= 10, "basic lands to sideboard in: " + land);
        }
        List<String> originalMain = names(sb.path("main"));
        StringJoiner newMain = new StringJoiner(",");
        for (int i = 1; i < mainSize; i++) {
            newMain.add(Integer.toString(i));
        }
        newMain.add(Integer.toString(mainSize)); // first sideboard card
        alex.send(
                "{\"type\":\"reply\",\"requestId\":" + request.path("requestId").asInt()
                        + ",\"value\":{\"kind\":\"indices\",\"indices\":[" + newMain + "]}}");
        alex.autoPlay = true;
        awaitNewState(alex);

        // Forge's AI sideboards too, against the deck Alex played, and says so in the log of game two.
        List<String> sideboardLog = sideboardLog(alex);
        assertTrue(sideboardLog.get(0).startsWith("AI 1 studied the deck of Alex"), "log: " + sideboardLog);
        // Pool and decks come from the seed, so the plan is always the same. If a new Forge version plans no swap for
        // this pool, choose another seed in sealedPodWithDeck.
        assertTrue(sideboardLog.size() > 1, "no swap: " + sideboardLog);
        // "AI 1 -Out +In (reason)"
        Matcher swap = Pattern.compile("AI 1 -(.+) \\+(.+?) \\(.*").matcher(sideboardLog.get(1));
        assertTrue(swap.matches(), "log: " + sideboardLog);
        Deck aiDeck = aiDeck(alex);
        assertEquals(40, aiDeck.getMain().countAll());
        assertTrue(
                aiDeck.getMain().toFlatList().stream().anyMatch(c -> c.getName().equals(swap.group(2))));
        assertTrue(aiDeck.get(DeckSection.Sideboard).toFlatList().stream()
                .anyMatch(c -> c.getName().equals(swap.group(1))));

        JsonNode second = concedeGame(alex, 2);
        match = second.path("match");
        assertTrue(match.path("over").asBoolean());
        assertEquals("AI 1", match.path("winner").asText());
        alex.await("room", m -> "finished".equals(m.path("phase").asText()), SHORT);

        // The pod records the match: AI seat 1 won 2-0.
        JsonNode pod = alex.await("draft", m -> m.path("results").size() == 1, SHORT);
        JsonNode result = pod.path("results").get(0);
        assertEquals(0, result.path("seatA").asInt());
        assertEquals(1, result.path("seatB").asInt());
        assertEquals(0, result.path("winsA").asInt());
        assertEquals(2, result.path("winsB").asInt());
        assertEquals(1, result.path("winner").asInt());
        assertEquals(1, pod.path("standings").get(0).path("seat").asInt());
        assertEquals(1, pod.path("standings").get(0).path("matchWins").asInt());
        assertEquals(1, pod.path("standings").get(1).path("matchLosses").asInt());

        // A new match starts with the deck as built, not as sideboarded in the last match.
        playAi(alex);
        concedeGame(alex, 1);
        JsonNode again = nextGameSideboard(alex);
        assertEquals(originalMain, names(again.path("request").path("main")));
    }

    /** A game that ends at the board limit is a draw, and the match goes on with its next game. */
    @Test
    void theMatchGoesOnAfterTheBoardLimit() throws Exception {
        server.stop();
        server = GameHarness.startServer(GameHarness.settings(2).withMaxPermanents(2));
        port = server.start("127.0.0.1", 0);
        TestClient alex = sealedPodWithDeck();
        playAi(alex);
        JsonNode over = alex.await("gameOver", m -> true, GAME);
        alex.autoPlay = false;
        assertTrue(over.path("winner").isNull(), "a draw: " + over);
        assertFalse(over.path("match").path("over").asBoolean());
        nextGameSideboard(alex);
    }

    @Test
    void leavingTheRoomQuitsTheMatch() throws Exception {
        TestClient alex = sealedPodWithDeck();
        playAi(alex);
        alex.msg("type", "leaveRoom");
        alex.autoPlay = false;
        JsonNode pod = alex.await("draft", m -> m.path("results").size() == 1, GAME);
        JsonNode result = pod.path("results").get(0);
        assertEquals(1, result.path("winner").asInt(), "the player who left loses the match");
        assertEquals(0, result.path("winsA").asInt());
    }
}
