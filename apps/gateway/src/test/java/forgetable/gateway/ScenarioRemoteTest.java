package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * The gateway's side of an open question, from a fixed board (Scenario): no answer in time, a reconnect while the
 * question is open, and Forge's "that does not work" flash.
 */
@ExtendWith(TestSeed.class)
class ScenarioRemoteTest {

    /** No answer within FT_REPLY_TIMEOUT_SECONDS: the browser is told, Forge gets the fallback (cast cancelled). */
    @Test
    void unansweredQuestionFallsBack() throws Exception {
        try (Scenario s = Scenario.start("modal-spell", GameHarness.settings(120, 2))) {
            s.click(s.card("Abzan Charm"));
            JsonNode modes = s.awaitRequest("choose");
            int id = modes.path("requestId").asInt();
            JsonNode cancelled =
                    s.await("requestCancelled", m -> m.path("requestId").asInt() == id);
            assertEquals(id, cancelled.path("requestId").asInt());
            // Fallback for "choose a mode" = none: Forge takes the spell back.
            JsonNode state = s.awaitState(
                    st -> Scenario.names(st.path("players").get(0), "hand").contains("Abzan Charm"));
            assertEquals(20, state.path("players").get(0).path("life").asInt());
            // A late answer no longer fits.
            s.choose(modes, 0);
            s.await("error", m -> true);
        }
    }

    /** After a reconnect the open question comes again with the same id, and the answer still counts. */
    @Test
    void openQuestionIsResentAfterReconnect() throws Exception {
        try (Scenario s = Scenario.start("modal-spell")) {
            s.click(s.card("Abzan Charm"));
            JsonNode modes = s.awaitRequest("choose");
            int id = modes.path("requestId").asInt();

            s.reconnect();
            s.await("joined", m -> true);
            JsonNode again = s.await("request", m -> m.path("requestId").asInt() == id);
            assertEquals(modes.path("request"), again.path("request"), "the same question");
            s.settle();
            HiddenInfoTest.assertFilteredFor(s.state());

            s.choose(again, Scenario.option(again, "draw two cards"));
            s.payAndResolve();
            assertEquals(18, s.me().path("life").asInt());
            assertEquals(List.of("Island", "Island"), Scenario.names(s.me(), "hand"));
        }
    }

    /** Clicking oneself while declaring attackers: Forge flashes "incorrect", the browser gets a warning notice. */
    @Test
    void incorrectClickGivesAWarning() throws Exception {
        try (Scenario s = Scenario.start("attack-planeswalker")) {
            s.ok();
            s.awaitPrompt("Beginning of Combat");
            s.settle();
            s.ok();
            s.awaitPrompt("select player/card you wish to attack");
            s.settle();
            s.clickPlayer(s.me().path("id").asInt());
            JsonNode notice = s.await("notice", m -> true);
            assertEquals("warning", notice.path("level").asText(), notice.toString());
            s.assertNoRequest(Duration.ofMillis(300));
            assertTrue(s.state().path("combat").isNull()
                    || s.state().path("combat").path("attackers").isEmpty());
        }
    }
}
