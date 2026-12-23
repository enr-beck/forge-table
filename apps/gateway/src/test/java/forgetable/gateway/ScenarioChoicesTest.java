package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Choices Forge asks while a spell or land resolves, each from a fixed board (Scenario): colour, card name,
 * creature type, which creature to sacrifice, a coin flip call, an opponent's hand revealed; dividing damage among targets while casting; and
 * casting a modal double-faced card's land face and a spell with flashback from the graveyard.
 */
@ExtendWith(TestSeed.class)
class ScenarioChoicesTest {

    @Test
    void chooseAColour() throws Exception {
        try (Scenario s = Scenario.start("choose-color")) {
            s.click(s.card("Painter's Servant"));
            JsonNode colours = s.payAndResolve();
            assertEquals("choose", colours.path("request").path("kind").asText(), colours.toString());
            assertEquals(
                    List.of("black", "blue", "green", "red", "white"),
                    labels(colours).stream().map(String::toLowerCase).sorted().toList());
            // Forge's colour names, each with its mana symbol (phase 056).
            assertEquals(List.of("W", "U", "B", "R", "G"), manaSymbols(colours), colours.toString());
            s.choose(colours, Scenario.option(colours, "Blue"));
            s.passUntilStackEmpty();
            assertTrue(Scenario.names(s.me(), "battlefield").contains("Painter's Servant"));
        }
    }

    /** Modes that are only names: the request brings the card from the stack, whose text explains them. */
    @Test
    void namedModesComeWithTheirCard() throws Exception {
        try (Scenario s = Scenario.start("named-modes")) {
            int siege = s.card("Windcrag Siege");
            s.click(siege);
            JsonNode modes = s.payAndResolve();
            assertEquals(List.of("Mardu", "Jeskai"), labels(modes), modes.toString());
            JsonNode shown = modes.path("request").path("shownCards");
            assertEquals(1, shown.size(), modes.toString());
            assertEquals("Windcrag Siege", shown.get(0).path("name").asText());
            assertTrue(shown.get(0).path("text").asText().contains("• Mardu — If a creature"), shown.toString());
            for (JsonNode option : modes.path("request").path("options")) {
                assertEquals(shown.get(0).path("id"), option.path("ref").path("id"), modes.toString());
            }
            s.choose(modes, Scenario.option(modes, "Jeskai"));
            s.passUntilStackEmpty();
            assertTrue(Scenario.names(s.me(), "battlefield").contains("Windcrag Siege"));

            s.click(s.card("Abundant Harvest"));
            JsonNode kinds = s.payAndResolve();
            assertEquals(List.of("Land", "Nonland"), labels(kinds), kinds.toString());
            String text = kinds.path("request")
                    .path("shownCards")
                    .path(0)
                    .path("text")
                    .asText();
            assertTrue(text.startsWith("Choose land or nonland."), kinds.toString());
            s.assertNoCrash();
        }
    }

    /** Forge offers every card name (thousands); the answer is one of them. */
    @Test
    void nameACard() throws Exception {
        try (Scenario s = Scenario.start("card-name")) {
            s.click(s.card("Pithing Needle"));
            JsonNode names = s.payAndResolve();
            assertEquals("choose", names.path("request").path("kind").asText(), names.toString());
            List<String> labels = labels(names);
            assertTrue(labels.size() > 1000, "every card name: " + labels.size());
            assertEquals(labels.size(), new java.util.HashSet<>(labels).size(), "every name once");
            // A card name is no land type, even "Island" (phase 056).
            assertEquals("", manaSymbols(names).get(labels.indexOf("Island")), "no mana symbol on card names");
            // The deck (60 Islands) is legal in Standard: Forge's Standard filter marks which names belong to it.
            JsonNode format = names.path("request").path("format");
            assertEquals("Standard", format.path("name").asText(), format.toString());
            List<String> standard = new java.util.ArrayList<>();
            format.path("inFormat").forEach(i -> standard.add(labels.get(i.asInt())));
            assertTrue(standard.contains("Island") && standard.size() < labels.size(), standard.size() + " names");
            assertFalse(standard.contains("Black Lotus"), "not in Standard");
            assertTrue(standard.stream().noneMatch(n -> n.startsWith("A-")), "no rebalanced Alchemy cards");
            s.choose(names, labels.indexOf("Llanowar Elves"));
            s.passUntilStackEmpty();
            assertTrue(Scenario.names(s.me(), "battlefield").contains("Pithing Needle"));
        }
    }

    @Test
    void chooseACreatureType() throws Exception {
        try (Scenario s = Scenario.start("creature-type")) {
            s.click(s.card("Cavern of Souls"));
            JsonNode types = s.awaitRequest("choose");
            List<String> labels = labels(types);
            assertTrue(labels.contains("Elf") && labels.contains("Goblin"), labels.toString());
            assertEquals(1, types.path("request").path("min").asInt());
            s.choose(types, labels.indexOf("Elf"));
            s.awaitState(st -> st.path("players").get(0).path("battlefield").size() == 1);
            assertEquals(List.of("Cavern of Souls"), Scenario.names(s.me(), "battlefield"));
        }
    }

    /** Phase 056: Forge's basic land types as plain strings, each with its mana symbol. */
    @Test
    void chooseABasicLandType() throws Exception {
        try (Scenario s = Scenario.start("basic-land-type")) {
            s.click(s.card("Realmwright"));
            JsonNode types = s.payAndResolve();
            assertEquals("choose", types.path("request").path("kind").asText(), types.toString());
            List<String> labels = labels(types);
            assertEquals(List.of("Forest", "Island", "Mountain", "Plains", "Swamp"), sorted(labels), labels.toString());
            List<String> symbols = manaSymbols(types);
            assertEquals("W", symbols.get(labels.indexOf("Plains")), types.toString());
            assertEquals("G", symbols.get(labels.indexOf("Forest")), types.toString());
            s.choose(types, labels.indexOf("Swamp"));
            s.passUntilStackEmpty();
            assertTrue(Scenario.names(s.me(), "battlefield").contains("Realmwright"));
            s.assertNoCrash();
        }
    }

    /** Each player sacrifices a creature: the bot picks which of its two, the AI loses its only one. */
    @Test
    void chooseWhatToSacrifice() throws Exception {
        try (Scenario s = Scenario.start("sacrifice")) {
            int elves = s.card("Llanowar Elves");
            int bears = s.card("Grizzly Bears");
            s.click(s.card("Innocent Blood"));
            s.payAndResolve();
            JsonNode selection = s.await("selection", m -> Scenario.offers(m, elves));
            assertTrue(Scenario.offers(selection, bears), selection.toString());
            assertEquals(2, selection.path("cardIds").size(), "only the bot's own creatures: " + selection);
            s.click(elves);
            s.passUntilStackEmpty();
            assertEquals(List.of("Grizzly Bears", "Swamp"), sorted(Scenario.names(s.me(), "battlefield")));
            assertEquals(List.of("Innocent Blood", "Llanowar Elves"), sorted(Scenario.names(s.me(), "graveyard")));
            assertEquals(List.of("Hill Giant"), Scenario.names(s.opponent(), "graveyard"));
        }
    }

    /**
     * "Call the coin flip": a yes/no prompt with Forge's labels heads and tails. Who wins is up to the random
     * numbers, so only the question and that the flip is shown are checked.
     */
    @Test
    void callACoinFlip() throws Exception {
        try (Scenario s = Scenario.start("coin-flip")) {
            s.click(s.card("Stitch in Time"));
            JsonNode call = s.payAndResolve();
            assertTrue(call.path("text").asText().contains("Call coin flip"), call.toString());
            JsonNode buttons = s.await("buttons", m -> m.path("question").asBoolean());
            assertEquals("heads", buttons.path("okLabel").asText(), buttons.toString());
            assertEquals("tails", buttons.path("cancelLabel").asText(), buttons.toString());
            s.ok();
            JsonNode flip = s.await("coinFlip", m -> true);
            assertEquals(s.me().path("id").asInt(), flip.path("playerId").asInt(), flip.toString());
            assertTrue(flip.path("heads").isBoolean(), flip.toString());
            assertFalse(flip.path("startingToss").asBoolean(), flip.toString());
            JsonNode after = s.passUntilStackEmpty();
            assertTrue(after.path("priority").asBoolean(), "the game goes on: " + after);
            assertEquals(List.of("Stitch in Time"), Scenario.names(s.me(), "graveyard"));
        }
    }

    /**
     * "Divided as you choose among one or two targets": the dialog carries Forge's sentence with the label it passes
     * ("damage"), not an empty text (bot run finding "distribute without any text").
     */
    @Test
    void divideDamageAmongTargets() throws Exception {
        try (Scenario s = Scenario.start("divide-damage")) {
            int opponent = s.opponent().path("id").asInt();
            int elves = s.card("Llanowar Elves");
            s.click(s.card("Arc Lightning"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            s.await("selection", m -> Scenario.offers(m, elves));
            s.click(elves);
            s.await("selection", m -> m.path("chosen").toString().contains("\"id\":" + elves));
            s.settle();
            s.ok(); // no third target
            JsonNode divide = s.awaitRequest("distribute");
            JsonNode request = divide.path("request");
            assertEquals(3, request.path("total").asInt(), divide.toString());
            assertEquals(1, request.path("least").asInt(), "Forge wants at least 1 for each target: " + divide);
            assertEquals(2, request.path("targets").size(), divide.toString());
            assertTrue(request.path("lethal").isNull() || request.path("lethal").isMissingNode(), divide.toString());
            String text = request.path("text").asText();
            assertTrue(text.contains("damage") && text.contains("Arc Lightning"), divide.toString());
            // Forge's targets come in no fixed order (a HashMap): 1 for the Elves, 2 for the player.
            boolean elvesFirst = "card"
                    .equals(request.path("targets")
                            .get(0)
                            .path("ref")
                            .path("kind")
                            .asText());
            String amounts = elvesFirst ? "[1,2]" : "[2,1]";
            s.reply(divide, "{\"kind\":\"amounts\",\"amounts\":" + amounts + "}");
            s.payAndResolve();
            assertEquals(18, s.opponent().path("life").asInt());
            assertEquals(List.of("Llanowar Elves"), Scenario.names(s.opponent(), "graveyard"));
        }
    }

    /**
     * Peek: Forge reveals the opponent's hand (showRevealedCards) and waits for OK. The cards travel with the
     * selection (shownCards) for as long as Forge shows them, not in cardIds: there is nothing to choose.
     */
    @Test
    void lookAtAnOpponentsHand() throws Exception {
        try (Scenario s = Scenario.start("reveal-hand")) {
            int opponent = s.opponent().path("id").asInt();
            s.click(s.card("Peek"));
            s.await("selection", m -> Scenario.containsPlayer(m.path("targets"), opponent));
            s.clickPlayer(opponent);
            JsonNode prompt = s.payAndResolve();
            assertTrue(prompt.path("text").asText().contains("hand"), prompt.toString());
            JsonNode shown = s.await("selection", m -> !m.path("shownCards").isEmpty());
            List<String> names = new ArrayList<>();
            shown.path("shownCards").forEach(c -> names.add(c.path("name").asText()));
            assertEquals(List.of("Forest", "Grizzly Bears"), sorted(names), shown.toString());
            assertTrue(shown.path("cardIds").isEmpty(), "nothing to choose: " + shown);
            s.ok();
            s.await("selection", m -> m.path("shownCards").isEmpty());
            s.passUntilStackEmpty();
            assertEquals(1, Scenario.names(s.me(), "hand").size(), "Peek draws a card");
        }
    }

    /** A modal double-faced card offers its spell and its land face; the land face goes to the battlefield. */
    @Test
    void playTheLandFaceOfAModalDoubleFacedCard() throws Exception {
        try (Scenario s = Scenario.start("mdfc")) {
            s.click(s.card("Shatterskull Smashing"));
            JsonNode faces = s.awaitRequest("choose");
            assertEquals(2, faces.path("request").path("options").size(), faces.toString());
            s.choose(faces, Scenario.option(faces, "Play land"));
            JsonNode payLife = s.passUntilStackEmpty();
            assertTrue(payLife.path("text").asText().contains("pay 3 life"), payLife.toString());
            s.cancel(); // no: the land enters tapped
            s.awaitState(st -> st.path("players").get(0).path("battlefield").size() == 1);
            JsonNode land = s.me().path("battlefield").get(0);
            assertEquals("Shatterskull, the Hammer Pass", land.path("name").asText(), land.toString());
            assertTrue(land.path("tapped").asBoolean());
            assertEquals(20, s.me().path("life").asInt());
        }
    }

    @Test
    void castWithFlashbackFromTheGraveyard() throws Exception {
        try (Scenario s = Scenario.start("flashback")) {
            s.click(s.card("Think Twice"));
            s.payAndResolve();
            assertEquals(List.of("Island"), Scenario.names(s.me(), "hand"));
            assertEquals(List.of("Think Twice"), Scenario.names(s.me(), "exile"));
            assertEquals(List.of(), Scenario.names(s.me(), "graveyard"));
        }
    }

    private static List<String> labels(JsonNode request) {
        List<String> out = new ArrayList<>();
        request.path("request")
                .path("options")
                .forEach(o -> out.add(o.path("label").asText()));
        return out;
    }

    /** The mana symbol of each option, "" where there is none. */
    private static List<String> manaSymbols(JsonNode request) {
        List<String> out = new ArrayList<>();
        request.path("request")
                .path("options")
                .forEach(o ->
                        out.add(o.path("mana").isNull() ? "" : o.path("mana").asText()));
        return out;
    }

    private static List<String> sorted(List<String> names) {
        return names.stream().sorted().toList();
    }
}
