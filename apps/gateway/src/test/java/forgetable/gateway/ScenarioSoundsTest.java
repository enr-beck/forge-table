package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * The game events for sounds (phase 048, server message gameEvents) from fixed boards: a countered spell, damage by a
 * spell, combat damage and a draw. Only kind and player are sent, never a card.
 */
@ExtendWith(TestSeed.class)
class ScenarioSoundsTest {

    @Test
    void aCounteredSpell() throws Exception {
        try (Scenario s = Scenario.start("counterspell")) {
            int me = s.me().path("id").asInt();
            s.click(s.card("Divination"));
            s.await("buttons", m -> m.path("okEnabled").asBoolean());
            s.ok(); // pay with Auto
            s.awaitPrompt("Stack: 1 to Resolve");
            s.settle();
            int stackId = s.state().path("stack").get(0).path("id").asInt();
            s.click(s.card("Counterspell"));
            s.await("selection", m -> m.path("targets").size() > 0);
            s.clickStackItem(stackId);
            s.payAndResolve();
            s.settle();
            JsonNode countered = s.bot.await("gameEvents", m -> has(m, "countered", me), Scenario.WAIT);
            assertEquals(1, count(s, "countered"), "only Divination was countered, not Counterspell: " + countered);
            assertEquals(0, count(s, "draw"), "Divination did not resolve");
            assertEntriesHaveOnlyKindPlayerCount(countered);
        }
    }

    @Test
    void damageByASpell() throws Exception {
        try (Scenario s = Scenario.start("mana-pool")) {
            int opponent = s.opponent().path("id").asInt();
            s.click(s.card("Lightning Bolt"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.awaitPrompt("Pay Mana Cost");
            s.settle();
            s.act("{\"kind\":\"useMana\",\"color\":\"R\"}");
            s.passUntilStackEmpty();
            s.bot.await("gameEvents", m -> has(m, "damage", opponent), Scenario.WAIT);
            assertEquals(0, count(s, "countered"), "Lightning Bolt resolved");
            assertEquals(0, count(s, "combatDamage"));
        }
    }

    @Test
    void combatDamageAndADraw() throws Exception {
        try (Scenario s = Scenario.start("block")) {
            int me = s.me().path("id").asInt();
            int ai = s.opponent().path("id").asInt();
            // through the rest of the own turn into the AI's attack, then no block
            JsonNode next = null;
            for (int i = 0; i < 40; i++) {
                next = s.await(m -> ("buttons".equals(m.path("type").asText())
                                && m.path("block").asBoolean())
                        || ("prompt".equals(m.path("type").asText())
                                && m.path("priority").asBoolean()));
                if (next.path("block").asBoolean()) {
                    break;
                }
                s.await("buttons", m -> m.path("okEnabled").asBoolean());
                s.ok();
            }
            assertTrue(next != null && next.path("block").asBoolean(), "the AI did not attack");
            s.settle();
            s.act("{\"kind\":\"passUntilEndOfTurn\"}");
            s.bot.await("gameEvents", m -> has(m, "combatDamage", me), Scenario.WAIT);
            s.bot.await("gameEvents", m -> has(m, "draw", ai), Scenario.WAIT);
            assertEquals(0, count(s, "damage"), "the Hill Giant's damage is combat damage");
        }
    }

    private static boolean has(JsonNode message, String kind, int playerId) {
        for (JsonNode e : message.path("events")) {
            if (kind.equals(e.path("kind").asText()) && e.path("playerId").asInt() == playerId) {
                return true;
            }
        }
        return false;
    }

    /** How often this kind came in all gameEvents so far, counts added up. */
    private static int count(Scenario s, String kind) {
        int n = 0;
        for (JsonNode m : s.bot.ofType("gameEvents")) {
            for (JsonNode e : m.path("events")) {
                if (kind.equals(e.path("kind").asText())) {
                    n += e.path("count").asInt();
                }
            }
        }
        return n;
    }

    private static void assertEntriesHaveOnlyKindPlayerCount(JsonNode message) {
        for (JsonNode e : message.path("events")) {
            assertEquals(3, e.size(), "kind, playerId and count only: " + e);
        }
    }
}
