package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.protocol.ProtocolVersion;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/** One human (a passive bot) vs the AI in a room, driven only through the JSON protocol. */
@ExtendWith(TestSeed.class)
class GatewayGameTest {

    @Test
    void wholeGameRunsThroughTheProtocol() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();

        assertTrue(
                t.finished(),
                "game did not end within " + GameHarness.timeout() + "; last messages: " + tail(t.received()));
        assertEquals("welcome", t.received().get(0).path("type").asText());
        assertEquals(
                ProtocolVersion.VALUE,
                t.received().get(0).path("protocolVersion").asInt());

        assertFalse(t.ofType("state").isEmpty(), "no state received");
        assertFalse(t.ofType("buttons").isEmpty(), "no buttons received");
        assertFalse(t.ofType("prompt").isEmpty(), "no prompt received");
        assertEquals(List.of(), t.ofType("error"), "the gateway reported protocol errors");

        // The toss for who goes first at the start of the match, once, for whoever won it (either player).
        List<JsonNode> flips = t.ofType("coinFlip");
        assertEquals(1, flips.size(), "expected the starting coin toss: " + flips);
        assertTrue(flips.get(0).path("startingToss").asBoolean(), flips.toString());

        List<JsonNode> over = t.ofType("gameOver");
        assertEquals(1, over.size(), "expected exactly one gameOver");
        String aiName =
                t.ofType("room").get(0).path("seats").path(1).path("name").asText();
        assertEquals(aiName, over.get(0).path("winner").asText(), "a bot that never plays should lose");

        List<JsonNode> states = t.ofType("state");
        JsonNode last = states.get(states.size() - 1).path("state");
        assertTrue(last.path("gameOver").asBoolean(), "last state should be game over");
        assertTrue(last.path("turn").asInt() > 1, "the game should last more than one turn");
    }

    private static String tail(List<JsonNode> received) {
        int from = Math.max(0, received.size() - 5);
        return received.subList(from, received.size()).toString();
    }
}
