package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.BooleanSupplier;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Forge's "which ability of this card?" question (IGuiGame.getAbilityToPlay) reaches the client as a
 * choose request with sourceId = the card, so the web client can show the options next to it.
 * A cycling land (play it or cycle it) makes Forge ask that question as soon as the bot clicks one.
 */
@ExtendWith(TestSeed.class)
class AbilityChoiceTest {

    // Only cycling lands: from the second own turn on, an untapped Cave pays for cycling while the land
    // drop is still free, so a click on a Cave in hand offers both "play land" and "cycling".
    private static final String DECK = "60 Forgotten Cave\n";

    @Test
    void abilityChoiceCarriesTheSourceCard() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = null;
        try {
            bot = TestClient.connect(port);
            bot.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    null,
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", DECK);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.autoPlay = true;
            bot.playCards = true; // clicks playable hand cards, answers choose with the first option
            bot.msg("type", "setReady", "ready", true);

            JsonNode message = bot.await(
                    "request",
                    m -> m.path("request").has("sourceId")
                            && !m.path("request").path("sourceId").isNull(),
                    Duration.ofSeconds(90));
            JsonNode request = message.path("request");

            assertEquals("choose", request.path("kind").asText());
            int source = request.path("sourceId").asInt();
            assertTrue(request.path("options").size() >= 2, "Forge offers more than one ability: " + request);
            for (JsonNode option : request.path("options")) {
                assertEquals("card", option.path("ref").path("kind").asText(), "option of " + request);
                assertEquals(source, option.path("ref").path("id").asInt(), "option of " + request);
            }
            assertTrue(
                    handBefore(bot, message).contains(source), "source " + source + " is a card in the bot's own hand");
        } finally {
            if (bot != null) {
                bot.close();
                // One message per line, like the vs-AI transcripts (see learnings: "Hanging gateway tests").
                synchronized (bot.received) {
                    Files.writeString(
                            Path.of("target", "ability-choice-transcript.jsonl"),
                            bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
                }
            }
            server.stop();
        }
    }

    /**
     * Clicks beside the open menu: Forge waits for the menu's answer, so they queue up behind it. Once the
     * menu is cancelled the old prompt is open again, but they must not be carried out then. Starts from a fixed
     * board (scenario ability-choice): two Caves in hand, a Mountain for cycling.
     */
    @Test
    void clicksWhileTheMenuIsOpenAreDropped() throws Exception {
        try (Scenario s = Scenario.start("ability-choice")) {
            TestClient bot = s.bot;
            List<Integer> hand = List.copyOf(handBefore(bot, null));
            int requests = bot.ofType("request").size();

            s.click(hand.get(0));
            waitFor(() -> bot.ofType("request").size() > requests, "no ability menu");
            int prompts = bot.ofType("prompt").size();
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + hand.get(1) + "}}");
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"passUntilEndOfTurn\"}}");
            int id = bot.ofType("request").get(requests).path("requestId").asInt();
            bot.send("{\"type\":\"reply\",\"requestId\":" + id + ",\"value\":{\"kind\":\"indices\",\"indices\":[]}}");
            Thread.sleep(1000); // time for a wrongly kept click to show
            assertEquals(requests + 1, bot.ofType("request").size(), "a click on another card opened its menu");
            for (JsonNode p :
                    bot.ofType("prompt").subList(prompts, bot.ofType("prompt").size())) {
                assertTrue(
                        p.path("text").asText().contains("Main phase, precombat"), "OK or pass was carried out: " + p);
            }

            // The prompt still works: a new OK passes priority.
            int before = bot.ofType("prompt").size();
            s.ok();
            waitFor(() -> bot.ofType("prompt").size() > before, "OK after the menu had no effect");
        }
    }

    /**
     * With a single Plains, Haliya (cast for {2}{W} or with warp for {W}) and Forgotten Cave (land drop or cycling
     * for {R}) each offer one option the player cannot pay: those come as unplayable, by Forge's own "playable" test.
     */
    @Test
    void optionsThatCannotBePaidAreUnplayable() throws Exception {
        try (Scenario s = Scenario.start("ability-unplayable")) {
            assertEquals(List.of("Warp"), playableOptions(s, "Haliya, Guided by Light"));
            JsonNode menu = s.awaitRequest("choose");
            // Forge names the normal cast without its cost; the gateway adds Forge's pay cost, warp has its own.
            assertEquals(
                    "Haliya, Guided by Light - Creature 3 / 3 {2}{W}",
                    menu.path("request").path("options").get(0).path("label").asText(),
                    "normal cast with its cost: " + menu);
            s.reply(menu, "{\"kind\":\"indices\",\"indices\":[]}");
            // Cancelled: the old prompt is open again, Forge sends no new one (see learnings: "no new prompt after an
            // empty choice"); a moment for Forge to get back to it.
            Thread.sleep(500);
            assertEquals(List.of("Play land"), playableOptions(s, "Forgotten Cave"));
        }
    }

    /** Clicks the hand card and returns the start of the labels of the options not marked unplayable. */
    private static List<String> playableOptions(Scenario s, String cardName) throws InterruptedException {
        s.click(s.card(cardName));
        JsonNode request = s.awaitRequest("choose").path("request");
        assertEquals(s.card(cardName), request.path("sourceId").asInt(), "menu at the card: " + request);
        Set<Integer> unplayable = new HashSet<>();
        request.path("unplayable").forEach(i -> unplayable.add(i.asInt()));
        assertEquals(1, unplayable.size(), "one option cannot be paid: " + request);
        List<String> out = new ArrayList<>();
        for (int i = 0; i < request.path("options").size(); i++) {
            if (!unplayable.contains(i)) {
                String label = request.path("options").get(i).path("label").asText();
                out.add(label.startsWith("Warp") ? "Warp" : label.startsWith("Play land") ? "Play land" : label);
            }
        }
        return out;
    }

    private static void waitFor(BooleanSupplier condition, String message) throws InterruptedException {
        long until = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (!condition.getAsBoolean() && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        assertTrue(condition.getAsBoolean(), message);
    }

    /** Ids of the bot's own hand cards in the last state before the given message (null: the last state). */
    private static Set<Integer> handBefore(TestClient bot, JsonNode message) {
        JsonNode state = null;
        synchronized (bot.received) {
            for (JsonNode m : bot.received) {
                if (m == message) {
                    break;
                }
                if ("state".equals(m.path("type").asText())) {
                    state = m.path("state");
                }
            }
        }
        Set<Integer> hand = new HashSet<>();
        if (state != null) {
            int you = state.path("youId").asInt();
            for (JsonNode p : state.path("players")) {
                if (p.path("id").asInt() == you) {
                    p.path("hand").forEach(c -> hand.add(c.path("id").asInt()));
                }
            }
        }
        return hand;
    }
}
