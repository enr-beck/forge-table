package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/**
 * Forge's "which ability of this card?" question (IGuiGame.getAbilityToPlay) reaches the client as a
 * choose request with sourceId = the card, so the web client can show the options next to it.
 * A cycling land (play it or cycle it) makes Forge ask that question as soon as the bot clicks one.
 */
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
            bot.msg("type", "createRoom", "playerName", "Bot", "opponent", "ai", "aiDeck", null);
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            bot.msg("type", "setDeck", "deck", DECK);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            bot.autoPlay = true;
            bot.playCards = true; // clicks playable hand cards, answers choose with the first option
            bot.msg("type", "setReady", "ready", true);

            JsonNode message = bot.await("request",
                    m -> m.path("request").has("sourceId") && !m.path("request").path("sourceId").isNull(),
                    Duration.ofSeconds(90));
            JsonNode request = message.path("request");

            assertEquals("choose", request.path("kind").asText());
            int source = request.path("sourceId").asInt();
            assertTrue(request.path("options").size() >= 2, "Forge offers more than one ability: " + request);
            for (JsonNode option : request.path("options")) {
                assertEquals("card", option.path("ref").path("kind").asText(), "option of " + request);
                assertEquals(source, option.path("ref").path("id").asInt(), "option of " + request);
            }
            assertTrue(handBefore(bot, message).contains(source), "source " + source + " is a card in the bot's own hand");
        } finally {
            if (bot != null) {
                bot.close();
                // One message per line, like the vs-AI transcripts (see learnings: "Hanging gateway tests").
                synchronized (bot.received) {
                    Files.writeString(Path.of("target", "ability-choice-transcript.jsonl"),
                            bot.received.stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
                }
            }
            server.stop();
        }
    }

    /** Ids of the bot's own hand cards in the last state before the given message. */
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
