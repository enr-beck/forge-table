package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * A game with a huge board ends in a draw instead of taking the server down (BoardGuard, FT_MAX_PERMANENTS and
 * FT_MAX_COUNTERS).
 */
@ExtendWith(TestSeed.class)
class BoardLimitTest {

    /** 27 Doubling Seasons turn two tokens into 268 million: Forge alone would never finish this effect. */
    @Test
    void anEndlessEffectEndsInADraw() throws Exception {
        try (Scenario s = Scenario.start("huge-board", GameHarness.settings(120).withMaxPermanents(500))) {
            FuzzSpectator spectator = s.watch();
            s.click(s.card("Raise the Alarm"));
            JsonNode next = s.payAndResolve();
            // Forge asks for the order of the Doubling Seasons, one less each time.
            while ("order".equals(next.path("request").path("kind").asText())) {
                s.choose(next, 0);
                next = s.await(m -> "request".equals(m.path("type").asText())
                        || "gameOver".equals(m.path("type").asText()));
            }
            assertEquals("gameOver", next.path("type").asText());
            assertTrue(next.path("winner").isNull(), "a draw: " + next);
            assertTrue(s.state().path("gameOver").asBoolean());

            JsonNode limit = s.await("boardLimit", m -> m.path("reached").asBoolean());
            assertEquals("Bot", limit.path("playerName").asText());
            assertEquals("permanents", limit.path("kind").asText());
            assertEquals(501, limit.path("count").asInt());
            assertEquals(500, limit.path("limit").asInt());
            assertEquals(2, s.receivedOfType("boardLimit").size(), "warning at half the limit, then the end");
            s.assertNoCrash();

            // Whoever connects again still learns why the game is over.
            s.reconnect();
            s.await("boardLimit", m -> m.path("reached").asBoolean());
            s.await("gameOver", m -> m.path("winner").isNull());
        }
    }

    /** The AI makes the endless board: it also thinks about the spell in copies of the game, which must end too. */
    @Test
    void theAisEndlessBoardEndsInADrawToo() throws Exception {
        try (Scenario s =
                Scenario.start("huge-board-ai", GameHarness.settings(120).withMaxPermanents(500))) {
            s.bot.resume();
            JsonNode over = s.await("gameOver", m -> true);
            assertTrue(over.path("winner").isNull(), "a draw: " + over);
            assertEquals(2, s.receivedOfType("boardLimit").size());
            s.assertNoCrash();
        }
    }

    /**
     * 20 Doubling Seasons double one +1/+1 counter to 1,048,576. Forge would run the triggers once per counter (the
     * nightly fuzz run of 2026-12-24 hung at 2^27); the game ends before that, at the usual limit of one million.
     */
    @Test
    void tooManyCountersEndInADraw() throws Exception {
        try (Scenario s = Scenario.start("huge-counters", GameHarness.settings(120))) {
            int bears = s.card("Grizzly Bears");
            s.click(s.card("Battlegrowth"));
            s.await("selection", m -> Scenario.offers(m, bears));
            s.click(bears);
            JsonNode next = s.payAndResolve();
            // Forge asks for the order of the Doubling Seasons, one less each time.
            while ("order".equals(next.path("request").path("kind").asText())) {
                s.choose(next, 0);
                next = s.await(m -> "request".equals(m.path("type").asText())
                        || "gameOver".equals(m.path("type").asText()));
            }
            assertEquals("gameOver", next.path("type").asText());
            assertTrue(next.path("winner").isNull(), "a draw: " + next);

            JsonNode limit = s.await("boardLimit", m -> m.path("reached").asBoolean());
            assertEquals("counters", limit.path("kind").asText());
            assertEquals("Bot", limit.path("playerName").asText());
            assertEquals(1 << 20, limit.path("count").asInt());
            assertEquals(1_000_000, limit.path("limit").asInt());
            assertEquals(1, s.receivedOfType("boardLimit").size(), "no warning before: counters double at once");
            s.assertNoCrash();
        }
    }

    /** Above half the limit everyone is warned once, and the game goes on. */
    @Test
    void aLargeBoardWarnsOnce() throws Exception {
        try (Scenario s = Scenario.start("huge-board", GameHarness.settings(120).withMaxPermanents(60))) {
            JsonNode limit = s.receivedOfType("boardLimit").get(0);
            assertFalse(limit.path("reached").asBoolean());
            assertEquals(33, limit.path("count").asInt());
            int turn = s.state().path("turn").asInt();
            s.passUntil(st -> st.path("turn").asInt() > turn
                    || !"MAIN1".equals(st.path("phase").asText()));
            assertEquals(1, s.receivedOfType("boardLimit").size());
            assertFalse(s.state().path("gameOver").asBoolean());
        }
    }
}
