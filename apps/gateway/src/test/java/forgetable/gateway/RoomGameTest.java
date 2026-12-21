package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Two humans (passive bots) in one room, through the real gateway: invite code, decks, ready,
 * a few turns with hidden information checked for both, reconnect with the session token,
 * and concede – by the player and after the reconnect grace period.
 */
@ExtendWith(TestSeed.class)
class RoomGameTest {

    private static final Duration SHORT = Duration.ofSeconds(10);
    private static final Duration GAME = Duration.ofSeconds(120);
    private static final int GRACE_SECONDS = 2;

    private GatewayServer server;
    private int port;

    @BeforeEach
    void start() {
        server = GameHarness.startServer(GameHarness.settings(GRACE_SECONDS));
        port = server.start("127.0.0.1", 0);
    }

    @AfterEach
    void stop() {
        server.stop();
    }

    /** Alex creates, Sam joins with the code, both set decks and get ready. Returns {alex, sam, token of alex}. */
    private Object[] startTwoHumanGame() throws Exception {
        TestClient alex = TestClient.connect(port);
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
        JsonNode joined = alex.await("joined", m -> true, SHORT);
        String code = joined.path("roomCode").asText();
        assertEquals(0, joined.path("seat").asInt());
        assertTrue(code.matches("[A-HJ-NP-Z2-9]{6}"), "unexpected code " + code);

        TestClient sam = TestClient.connect(port);
        sam.msg("type", "joinRoom", "code", code.toLowerCase(), "playerName", "Sam");
        assertEquals(1, sam.await("joined", m -> true, SHORT).path("seat").asInt());
        alex.await("room", m -> "Sam".equals(m.path("seats").get(1).path("name").asText()), SHORT);

        alex.msg("type", "setDeck", "deck", GameHarness.deck("backup/red-aggro.txt"));
        sam.msg("type", "setDeck", "deck", GameHarness.deck("backup/green-stompy.txt"));
        alex.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
        sam.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);

        alex.autoPlay = true;
        sam.autoPlay = true;
        alex.msg("type", "setReady", "ready", true);
        sam.msg("type", "setReady", "ready", true);
        alex.await("room", m -> "playing".equals(m.path("phase").asText()), SHORT);
        return new Object[] {alex, sam, joined.path("token").asText()};
    }

    @Test
    void twoHumansPlayReconnectAndConcede() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];
        String token = (String) game[2];

        alex.await("state", m -> m.path("state").path("turn").asInt() >= 3, GAME);
        sam.await("state", m -> m.path("state").path("turn").asInt() >= 3, GAME);

        // Each player sees the game from their own seat, filtered.
        int alexId = alex.ofType("state").get(0).path("state").path("youId").asInt();
        int samId = sam.ofType("state").get(0).path("state").path("youId").asInt();
        assertNotEquals(alexId, samId);
        for (TestClient c : List.of(alex, sam)) {
            for (JsonNode m : c.ofType("state")) {
                HiddenInfoTest.assertFilteredFor(m.path("state"));
            }
            assertEquals(List.of(), c.ofType("error"), "protocol errors");
        }

        // Alex's connection drops; Sam sees it; Alex comes back with the token.
        alex.abort();
        sam.await("room", m -> !m.path("seats").get(0).path("connected").asBoolean(), SHORT);
        TestClient alexAgain = TestClient.connect(port);
        alexAgain.autoPlay = true;
        alexAgain.msg("type", "resume", "token", token);
        assertEquals(0, alexAgain.await("joined", m -> true, SHORT).path("seat").asInt());
        JsonNode state = alexAgain.await("state", m -> true, SHORT).path("state");
        assertEquals(alexId, state.path("youId").asInt(), "resumed the wrong seat");
        sam.await(
                "room",
                m -> m.path("seats").get(0).path("connected").asBoolean()
                        && "playing".equals(m.path("phase").asText()),
                SHORT);

        // Alex gives up: both see Sam win, the room is finished.
        alexAgain.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
        assertEquals(
                "Sam", sam.await("gameOver", m -> true, GAME).path("winner").asText());
        assertEquals(
                "Sam",
                alexAgain.await("gameOver", m -> true, GAME).path("winner").asText());
        sam.await("room", m -> "finished".equals(m.path("phase").asText()), SHORT);

        sam.close();
        alexAgain.close();
    }

    /** A click without an open prompt is dropped; it must not hold up a concede behind it. */
    @Test
    void concedeIsNotHeldUpByALateClick() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];
        sam.holdAtPrompt = text -> text.contains("Priority: Sam");
        awaitHeld(sam);
        alex.autoPlay = false;

        // Forge waits for Sam, so Alex has no prompt: this OK is late.
        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
        assertEquals(
                "Sam", sam.await("gameOver", m -> true, SHORT).path("winner").asText());
        alex.close();
        sam.close();
    }

    /**
     * Draw offer (phase 048) between two humans: Sam declines the first one, the game goes on; Sam accepts the second
     * one and the game ends without a winner for both.
     */
    @Test
    void drawOfferDeclinedThenAccepted() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];
        alex.holdAtPrompt = text -> text.contains("Priority: Alex");
        awaitHeld(alex);
        int alexId = alex.ofType("state").get(0).path("state").path("youId").asInt();
        int samId = sam.ofType("state").get(0).path("state").path("youId").asInt();

        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"offerDraw\"}}");
        JsonNode offer = sam.await("drawOffer", m -> m.path("result").isNull(), SHORT);
        assertEquals(alexId, offer.path("offererId").asInt());
        assertEquals(samId, offer.path("votes").get(0).path("playerId").asInt());
        assertEquals("pending", offer.path("votes").get(0).path("vote").asText());
        alex.await("drawOffer", m -> m.path("result").isNull(), SHORT); // the offerer sees it too

        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"answerDraw\",\"accept\":false}}");
        alex.await("drawOffer", m -> "declined".equals(m.path("result").asText()), SHORT);
        int offersSeen = sam.ofType("drawOffer").size();

        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"offerDraw\"}}");
        long until = System.nanoTime() + SHORT.toNanos();
        while (sam.ofType("drawOffer").size() <= offersSeen && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        JsonNode second = sam.ofType("drawOffer").get(sam.ofType("drawOffer").size() - 1);
        assertTrue(second.path("result").isNull(), "a new offer, not the old result: " + second);
        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"answerDraw\",\"accept\":true}}");

        assertTrue(alex.await("gameOver", m -> true, SHORT).path("winner").isNull(), "a draw has no winner");
        assertTrue(sam.await("gameOver", m -> true, SHORT).path("winner").isNull(), "a draw has no winner");
        for (TestClient c : List.of(alex, sam)) {
            assertEquals(List.of(), c.ofType("error"), "protocol errors");
        }
        alex.close();
        sam.close();
    }

    /** The second click of a double click belongs to the prompt that the first one answered. */
    @Test
    void doubleClickOnOkAnswersOnlyOnePrompt() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];
        alex.holdAtPrompt = text -> text.contains("Priority: Alex");
        awaitHeld(alex);
        int before = priorityPrompts(alex).size();

        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        awaitMorePrompts(alex, before);
        Thread.sleep(1500); // time for a wrong second answer to bring up yet another prompt
        assertEquals(before + 1, priorityPrompts(alex).size(), "prompts: " + priorityPrompts(alex));
        alex.close();
        sam.close();
    }

    /** The name badge marks who has priority: both players see each change, not only the one Forge asks. */
    @Test
    void bothPlayersSeeWhoHasPriority() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];
        alex.holdAtPrompt =
                text -> text.matches("(?s)Priority: Alex\\s+Turn: \\d+ \\(Alex\\)\\s+Phase: Main phase, precombat.*");
        awaitHeld(alex);
        assertMarked("Alex", alex, sam);

        sam.holdAtPrompt = text -> text.contains("Priority: Sam");
        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        awaitHeld(sam);
        assertMarked("Sam", alex, sam);
        alex.close();
        sam.close();
    }

    private static void assertMarked(String name, TestClient... clients) throws InterruptedException {
        long until = System.nanoTime() + Duration.ofSeconds(2).toNanos();
        for (TestClient c : clients) {
            List<String> marked = List.of();
            while (!marked.equals(List.of(name)) && System.nanoTime() < until) {
                Thread.sleep(20);
                List<JsonNode> states = c.ofType("state");
                marked = PhaseStopsTest.withPriority(
                        states.get(states.size() - 1).path("state"));
            }
            assertEquals(List.of(name), marked, "player with priority");
        }
    }

    /** Cancel without an open prompt ends auto-pass at once (Forge's "cancel yield"). */
    @Test
    void cancelStopsAutoPassWhileTheOpponentHasPriority() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];
        alex.holdAtPrompt =
                text -> text.matches("(?s)Priority: Alex\\s+Turn: \\d+ \\(Alex\\)\\s+Phase: Main phase, precombat.*");
        awaitHeld(alex);
        List<String> prompts = priorityPrompts(alex);
        String turn = prompts.get(prompts.size() - 1).split("\n")[1]; // "Turn: 3 (Alex)"

        sam.holdAtPrompt = text -> text.contains("Priority: Sam");
        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"passUntilEndOfTurn\"}}");
        awaitHeld(sam);
        alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"cancel\"}}");
        Thread.sleep(300); // let the cancel arrive before Sam passes on another connection
        sam.autoPlay = true;
        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");

        awaitMorePrompts(alex, prompts.size());
        String next = priorityPrompts(alex).get(prompts.size());
        assertTrue(next.contains(turn), "Alex is asked again in the same turn (" + turn + "), but got: " + next);
        alex.close();
        sam.close();
    }

    private static void awaitHeld(TestClient c) throws InterruptedException {
        long until = System.nanoTime() + GAME.toNanos();
        while (c.autoPlay && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        assertFalse(c.autoPlay, "never reached the prompt to hold at");
    }

    private static void awaitMorePrompts(TestClient c, int count) throws InterruptedException {
        long until = System.nanoTime() + SHORT.toNanos();
        while (priorityPrompts(c).size() <= count && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        assertTrue(priorityPrompts(c).size() > count, "no further priority prompt; last: " + c.tail());
    }

    /** Priority prompts in order, without immediate repeats of the same text. */
    private static List<String> priorityPrompts(TestClient c) {
        List<String> out = new ArrayList<>();
        for (JsonNode m : c.ofType("prompt")) {
            String text = m.path("text").asText();
            if (text.startsWith("Priority: ")
                    && (out.isEmpty() || !out.get(out.size() - 1).equals(text))) {
                out.add(text);
            }
        }
        return out;
    }

    @Test
    void disconnectedPlayerConcedesAfterGracePeriod() throws Exception {
        Object[] game = startTwoHumanGame();
        TestClient alex = (TestClient) game[0];
        TestClient sam = (TestClient) game[1];

        sam.await("state", m -> m.path("state").path("turn").asInt() >= 1, GAME);
        alex.abort();
        JsonNode over = sam.await("gameOver", m -> true, Duration.ofSeconds(GRACE_SECONDS + 60));
        assertEquals("Sam", over.path("winner").asText());
        sam.await("room", m -> "finished".equals(m.path("phase").asText()), SHORT);
        sam.close();
    }

    @Test
    void wrongTokenAndWrongCodeAreRejected() throws Exception {
        TestClient c = TestClient.connect(port);
        c.msg("type", "resume", "token", "not-a-token");
        assertEquals(
                "invalid_token", c.await("error", m -> true, SHORT).path("code").asText());
        c.msg("type", "joinRoom", "code", "ZZZZZZ", "playerName", "X");
        c.await("error", m -> "room_not_found".equals(m.path("code").asText()), SHORT);
        assertFalse(c.ofType("joined").size() > 0);
        c.close();
    }
}
