package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * The stack and mana from fixed boards (Scenario): countering a spell on the stack, paying from the mana pool,
 * undoing a mana ability, convoke, and two triggers at once.
 */
@ExtendWith(TestSeed.class)
class ScenarioStackTest {

    @Test
    void counterASpellOnTheStack() throws Exception {
        try (Scenario s = Scenario.start("counterspell")) {
            s.click(s.card("Divination"));
            s.await("buttons", m -> m.path("okEnabled").asBoolean());
            s.ok(); // pay with Auto
            s.awaitPrompt("Stack: 1 to Resolve");
            s.settle();
            JsonNode divination = s.state().path("stack").get(0);

            s.click(s.card("Counterspell"));
            int stackId = divination.path("id").asInt();
            // Forge (InputSelectStackItems) offers the spell on the stack as a stack target, not as a card.
            JsonNode targets = s.await("selection", m -> m.path("targets").size() > 0);
            assertEquals("stack", targets.path("targets").get(0).path("kind").asText(), targets.toString());
            assertEquals(stackId, targets.path("targets").get(0).path("id").asInt(), targets.toString());
            s.clickStackItem(stackId);
            s.payAndResolve();
            assertEquals(List.of(), Scenario.names(s.me(), "hand"), "Divination was countered: no cards drawn");
            assertEquals(
                    List.of("Counterspell", "Divination"),
                    Scenario.names(s.me(), "graveyard").stream().sorted().toList());
        }
    }

    @Test
    void payFromTheManaPool() throws Exception {
        try (Scenario s = Scenario.start("mana-pool")) {
            assertEquals(2, s.me().path("manaPool").path("R").asInt());
            int opponent = s.opponent().path("id").asInt();
            s.click(s.card("Lightning Bolt"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.awaitPrompt("Pay Mana Cost");
            s.settle();
            s.act("{\"kind\":\"useMana\",\"color\":\"R\"}");
            s.passUntilStackEmpty();
            assertEquals(17, s.opponent().path("life").asInt());
            assertEquals(1, s.me().path("manaPool").path("R").asInt(), "one red mana is left");
        }
    }

    /** Tapping a land for mana at priority can be undone: the land untaps, the pool is empty again. */
    @Test
    void undoAManaAbility() throws Exception {
        try (Scenario s = Scenario.start("undo")) {
            int mountain = s.card("Mountain");
            s.click(mountain);
            JsonNode buttons =
                    s.await("buttons", m -> "Undo".equals(m.path("cancelLabel").asText()));
            assertTrue(buttons.path("cancelEnabled").asBoolean(), buttons.toString());
            s.settle();
            assertEquals(1, s.me().path("manaPool").path("R").asInt());
            assertEquals(0, Scenario.untapped(s.me(), "Mountain"));

            s.act("{\"kind\":\"undo\"}");
            s.awaitState(
                    st -> st.path("players").get(0).path("manaPool").path("R").asInt() == 0);
            s.settle();
            assertEquals(1, Scenario.untapped(s.me(), "Mountain"));
        }
    }

    @Test
    void convokeTapsCreatures() throws Exception {
        try (Scenario s = Scenario.start("convoke")) {
            int opponent = s.opponent().path("id").asInt();
            s.click(s.card("Stoke the Flames"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.awaitPrompt("Convoke");
            s.settle();
            int goblin = s.card("Raging Goblin");
            int piker = s.card("Goblin Piker");
            // Forge's convoke prompt offers no list of creatures (its selection only has the chosen ones), so they
            // are not marked in the client; a click on one still taps it for the cost.
            s.click(goblin);
            s.await("selection", m -> m.path("chosen").toString().contains("\"id\":" + goblin));
            s.click(piker);
            s.settle();
            s.ok(); // done choosing creatures
            s.payAndResolve(); // the rest with the Mountains
            assertEquals(16, s.opponent().path("life").asInt());
            assertEquals(0, Scenario.untapped(s.me(), "Raging Goblin"), "tapped for convoke");
            assertEquals(0, Scenario.untapped(s.me(), "Goblin Piker"), "tapped for convoke");
            assertEquals(0, Scenario.untapped(s.me(), "Mountain"));
        }
    }

    @Test
    void twoTriggersAtOnce() throws Exception {
        try (Scenario s = Scenario.start("trigger-order")) {
            s.click(s.card("Grizzly Bears"));
            JsonNode order = s.payAndResolve();
            assertEquals("order", order.path("request").path("kind").asText(), order.toString());
            JsonNode items = order.path("request").path("items");
            assertEquals(2, items.size());
            assertEquals(2, order.path("request").path("min").asInt(), "both triggers, in an order");
            assertTrue(order.path("request").path("simultaneousAbilities").asBoolean(), "a trigger order (phase 045)");
            s.choose(order, 1, 0); // Impact Tremors first
            s.passUntilStackEmpty();
            assertEquals(21, s.me().path("life").asInt());
            assertEquals(19, s.opponent().path("life").asInt());
        }
    }
}
