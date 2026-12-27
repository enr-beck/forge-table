package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.gamemodes.match.input.Input;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * Forge's common decisions that games from decks hardly ever reach, each from a fixed board (Scenario): modal
 * spells, X costs, "may" triggers, optional costs.
 */
@ExtendWith(TestSeed.class)
class ScenarioCommonTest {

    @Test
    void modalSpellOffersOnlyTheModesForgeAllows() throws Exception {
        try (Scenario s = Scenario.start("modal-spell")) {
            s.click(s.card("Abzan Charm"));
            JsonNode modes = s.awaitRequest("choose");
            JsonNode request = modes.path("request");
            assertEquals(1, request.path("min").asInt());
            assertEquals(1, request.path("max").asInt());
            // No creature with power 3 or more: Forge leaves out the exile mode.
            assertEquals(2, request.path("options").size(), request.toString());
            s.choose(modes, Scenario.option(modes, "draw two cards"));

            s.payAndResolve();
            JsonNode me = s.me();
            assertEquals(18, me.path("life").asInt());
            assertEquals(List.of("Island", "Island"), Scenario.names(me, "hand"));
            assertTrue(Scenario.names(me, "graveyard").contains("Abzan Charm"));
        }
    }

    /** X from Forge's number list, then a target: Blaze for 2 kills the Grizzly Bears. */
    @Test
    void xCostFromTheNumberList() throws Exception {
        try (Scenario s = Scenario.start("x-cost")) {
            int bears = s.card("Grizzly Bears");
            s.click(s.card("Blaze"));
            JsonNode x = s.awaitRequest("choose");
            assertTrue(x.path("request").path("text").asText().contains("X"), x.toString());
            // 0 to 9, then "Other..." for a number Forge does not list
            assertEquals(
                    "0", x.path("request").path("options").get(0).path("label").asText());
            s.choose(x, Scenario.option(x, "2"));

            s.await("selection", m -> Scenario.offers(m, bears));
            s.click(bears);
            s.payAndResolve();
            assertEquals(List.of("Grizzly Bears"), Scenario.names(s.opponent(), "graveyard"));
            assertEquals(2, Scenario.untapped(s.me(), "Mountain"), "X=2 plus {R} taps three of five Mountains");
        }
    }

    /** "Other..." in the number list makes Forge ask for a number as text (showInputDialog, numeric). */
    @Test
    void xCostTypedAsNumber() throws Exception {
        try (Scenario s = Scenario.start("x-cost")) {
            s.click(s.card("Blaze"));
            JsonNode x = s.awaitRequest("choose");
            s.choose(x, Scenario.option(x, "Other"));
            JsonNode input = s.awaitRequest("input");
            assertTrue(input.path("request").path("numeric").asBoolean(), input.toString());
            s.reply(input, "{\"kind\":\"text\",\"text\":\"4\"}");

            int opponent = s.opponent().path("id").asInt();
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.payAndResolve();
            assertEquals(16, s.opponent().path("life").asInt());
            assertEquals(0, Scenario.untapped(s.me(), "Mountain"));
        }
    }

    /** Elvish Pioneer's "you may put a basic land onto the battlefield": Forge asks yes/no (confirmTrigger). */
    @Test
    void mayTriggerAsksYesOrNo() throws Exception {
        try (Scenario s = Scenario.start("may-trigger")) {
            s.click(s.card("Elvish Pioneer"));
            JsonNode question = s.payAndResolve();
            assertTrue(
                    question.path("text").asText().contains("Use triggered ability of Elvish Pioneer"),
                    question.toString());
            assertTrue(
                    question.path("text")
                            .asText()
                            .contains("When Elvish Pioneer enters, you may put a basic land card from your hand"),
                    "says what the ability does: " + question);
            JsonNode buttons =
                    s.bot.ofType("buttons").get(s.bot.ofType("buttons").size() - 1);
            assertTrue(buttons.path("question").asBoolean(), "yes/no in the table centre: " + buttons);
            s.ok(); // yes

            int forest = s.card("Forest");
            s.await("selection", m -> Scenario.offers(m, forest));
            s.click(forest);
            s.passUntilStackEmpty();
            assertEquals(List.of(), Scenario.names(s.me(), "hand"));
            assertEquals(
                    2,
                    Scenario.names(s.me(), "battlefield").stream()
                            .filter("Forest"::equals)
                            .count());
            assertEquals(0, Scenario.untapped(s.me(), "Forest"), "the new Forest enters tapped");
        }
    }

    /**
     * Miracle: Forge asks about the drawn card before anything is on the stack, so there is no top ability to take the
     * question's text from. Found by the fuzz test (puzzle MTGP_05): the prompt crashed, and the player saw Yes and No
     * without a question.
     */
    @Test
    void miracleAsksWithAnEmptyStack() throws Exception {
        try (Scenario s = Scenario.start("miracle")) {
            s.ok(); // upkeep -> draw step
            JsonNode question = s.awaitPrompt("Use triggered ability of Blessings of Nature");
            assertFalse(question.path("priority").asBoolean(), question.toString());
            s.assertNoCrash();
        }
    }

    /**
     * Explore reveals the top card of the library. The card is not part of the state, so the reveal brings its
     * details along (shownCards): the browser shows the card with image and preview, not only its name.
     */
    @Test
    void revealedLibraryCardComesWithItsDetails() throws Exception {
        try (Scenario s = Scenario.start("explore")) {
            s.click(s.card("Merfolk Branchwalker"));
            JsonNode reveal = s.payAndResolve();
            JsonNode request = reveal.path("request");
            assertEquals("choose", request.path("kind").asText(), reveal.toString());
            assertEquals(0, request.path("max").asInt(), "a reveal: nothing to choose");
            assertTrue(request.path("text").asText().contains("Explore"), reveal.toString());
            JsonNode shown = request.path("shownCards");
            assertEquals(1, shown.size(), reveal.toString());
            assertEquals("Opt", shown.get(0).path("name").asText());
            assertEquals("library", shown.get(0).path("zone").asText());
            assertEquals(
                    request.path("options").get(0).path("ref").path("id").asInt(),
                    shown.get(0).path("id").asInt(),
                    "the shown card is the option's card");
            s.choose(reveal);
        }
    }

    /** Kicker is offered as an optional cost; kicked, Burst Lightning deals 4 instead of 2. */
    @Test
    void kickerIsAnOptionalCost() throws Exception {
        try (Scenario s = Scenario.start("kicker")) {
            s.click(s.card("Burst Lightning"));
            JsonNode costs = s.awaitRequest("choose");
            assertEquals(0, costs.path("request").path("min").asInt(), "optional: none is fine");
            assertEquals(1, costs.path("request").path("options").size(), costs.toString());
            s.choose(costs, Scenario.option(costs, "Kicker"));

            int opponent = s.opponent().path("id").asInt();
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.payAndResolve();
            assertEquals(16, s.opponent().path("life").asInt());
            assertEquals(0, Scenario.untapped(s.me(), "Mountain"));
        }
    }

    /** Without buyback the spell goes to the graveyard; with it, back to the hand. */
    @Test
    void buybackReturnsTheSpell() throws Exception {
        try (Scenario s = Scenario.start("buyback")) {
            s.click(s.card("Whispers of the Muse"));
            JsonNode costs = s.awaitRequest("choose");
            s.choose(costs, Scenario.option(costs, "Buyback"));
            s.payAndResolve();
            assertEquals(
                    List.of("Island", "Whispers of the Muse"),
                    Scenario.names(s.me(), "hand").stream().sorted().toList());
            assertEquals(0, Scenario.untapped(s.me(), "Island"));
        }
    }

    /**
     * Auto pays a cost lowered by a sacrifice (PaymentInfo.payWithAuto; Forge's own Auto does nothing there). The
     * creature is sacrificed once, and only the lowered cost is paid.
     */
    @ParameterizedTest
    @CsvSource({
        "emerge, Emerge, Elder Deep-Fiend, Hill Giant, Island, 2",
        "offering, Offering, Patron of the Akki, Goblin Piker, Mountain, 1"
    })
    void autoPaysACostLoweredByASacrifice(
            String scenario, String way, String spell, String creature, String land, int landsLeft) throws Exception {
        try (Scenario s = Scenario.start(scenario)) {
            castWithSacrifice(s, way, spell, creature);
            s.ok();
            s.await("state", m -> Scenario.names(s.me(), "graveyard").contains(creature));
            s.settle();
            assertEquals(List.of(creature), Scenario.names(s.me(), "graveyard"), "sacrificed once");
            assertEquals(landsLeft, Scenario.untapped(s.me(), land), "only the lowered cost");
        }
    }

    /**
     * Watches for Forge's fix: presses Forge's own Auto button, past our workaround, and fails once that pays. Then
     * remove PaymentInfo.payWithAuto and autoForgotTheSacrifice, their use in PlayerActions.perform, and this test.
     */
    @ParameterizedTest
    @CsvSource({
        "emerge, Emerge, Elder Deep-Fiend, Hill Giant, Island",
        "offering, Offering, Patron of the Akki, Goblin Piker, Mountain"
    })
    void forgeStillCannotAutoPayAfterASacrifice(String scenario, String way, String spell, String creature, String land)
            throws Exception {
        try (Scenario s = Scenario.start(scenario)) {
            castWithSacrifice(s, way, spell, creature);
            Input payment = s.controller().getInputQueue().getInput();
            payment.selectButtonOK();
            s.settle();
            String fixed = "Forge's Auto pays " + way + " now: remove PaymentInfo.payWithAuto and this test";
            assertSame(payment, s.controller().getInputQueue().getInput(), fixed);
            assertEquals(5, Scenario.untapped(s.me(), land), fixed);
        }
    }

    /** Casts the spell with the sacrifice that lowers its cost, up to the payment with Forge's Auto button enabled. */
    private static void castWithSacrifice(Scenario s, String way, String spell, String creature) throws Exception {
        int sacrificed = s.card(creature);
        s.click(s.card(spell));
        JsonNode ways = s.awaitRequest("choose");
        s.choose(ways, Scenario.option(ways, way));
        s.await("selection", m -> Scenario.offers(m, sacrificed));
        s.click(sacrificed); // one is the most, so this also confirms
        s.await(
                "buttons",
                m -> m.path("okEnabled").asBoolean()
                        && "Auto".equals(m.path("okLabel").asText()));
    }
}
