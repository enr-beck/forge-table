package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/** Table actions outside of Forge's prompts (phase 048): moving a hand card, offering the AI a draw. */
@ExtendWith(TestSeed.class)
class ScenarioTableActionsTest {

    @Test
    void reorderTheOwnHand() throws Exception {
        try (Scenario s = Scenario.start("table-actions")) {
            s.settle();
            List<String> before = Scenario.names(s.me(), "hand");
            assertEquals(3, before.size(), "hand: " + before);
            String first = before.get(0);
            int firstId = s.card(first);

            // Forge's reorderHand: the first card goes to the last place, the others move up.
            s.act("{\"kind\":\"reorderHand\",\"cardId\":" + firstId + ",\"index\":2}");
            JsonNode after = s.awaitState(st -> first.equals(lastHandCard(st)));
            List<String> expected = List.of(before.get(1), before.get(2), first);
            assertEquals(expected, Scenario.names(you(after), "hand"));

            // A position outside the hand is refused; the order stays.
            s.act("{\"kind\":\"reorderHand\",\"cardId\":" + firstId + ",\"index\":3}");
            assertEquals(
                    "invalid_index", s.await("error", m -> true).path("code").asText());
            assertEquals(expected, Scenario.names(s.me(), "hand"));
        }
    }

    @Test
    void theAiDeclinesADraw() throws Exception {
        try (Scenario s = Scenario.start("table-actions")) {
            s.settle();
            int you = s.state().path("youId").asInt();
            s.act("{\"kind\":\"offerDraw\"}");
            JsonNode offer = s.await("drawOffer", m -> !m.path("result").isNull());
            assertEquals(you, offer.path("offererId").asInt());
            assertEquals("declined", offer.path("result").asText());
            assertEquals(1, offer.path("votes").size());
            assertEquals("declined", offer.path("votes").get(0).path("vote").asText());
            assertFalse(s.state().path("gameOver").asBoolean(), "the game goes on");
        }
    }

    private static String lastHandCard(JsonNode state) {
        JsonNode hand = you(state).path("hand");
        return hand.size() == 0 ? null : hand.get(hand.size() - 1).path("name").asText();
    }

    private static JsonNode you(JsonNode state) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                return p;
            }
        }
        throw new AssertionError("no own player in " + state);
    }
}
