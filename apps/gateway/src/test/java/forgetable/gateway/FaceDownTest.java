package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import forgetable.gateway.server.GatewayServer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.function.BooleanSupplier;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * The opponent's face-down cards: a click on one must reach Forge (only Forge knows whether it means
 * something), and nothing the client gets may say which card it is. Alex plays them, Sam clicks them.
 */
@ExtendWith(TestSeed.class)
class FaceDownTest {

    private static final Duration SHORT = Duration.ofSeconds(10);

    private GatewayServer server;
    private TestClient alex;
    private TestClient sam;

    @BeforeEach
    void start() throws Exception {
        server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        alex = TestClient.connect(port);
        sam = TestClient.connect(port);
    }

    @AfterEach
    void stop() throws Exception {
        // One message per line, like the vs-AI transcripts (see learnings: "Hanging gateway tests").
        for (TestClient bot : List.of(alex, sam)) {
            Files.writeString(
                    Path.of("target", "face-down-" + (bot == alex ? "alex" : "sam") + "-transcript.jsonl"),
                    List.copyOf(bot.received).stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
        }
        alex.close();
        sam.close();
        server.stop();
    }

    /** War Behemoth has morph: Forge offers to cast it face down for {3}. */
    @Test
    void faceDownCreatureCanBeTargeted() throws Exception {
        alex.preferredOption = "face down";
        playUntilSamHolds(
                "30 Mountain\n30 War Behemoth\n",
                "battlefield",
                text -> text.startsWith("Priority: Sam")
                        && text.contains("Stack: Empty")
                        && handCard("Shock") != null
                        && hasUntappedLand());
        int creature = faceDownCard("battlefield").path("id").asInt();
        assertNotNamed("War Behemoth");

        click(handCard("Shock"));
        waitFor(
                () -> last("selection").path("cardIds").toString().matches(".*\\b" + creature + "\\b.*"),
                "Forge does not offer the face-down creature as a target");
        click(creature);
        waitFor(() -> last("buttons").path("okLabel").asText().equals("Auto"), "no payment after the target");
        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        waitFor(
                () -> {
                    JsonNode target = last("state")
                            .path("state")
                            .path("stack")
                            .path(0)
                            .path("targets")
                            .path(0);
                    return "card".equals(target.path("kind").asText())
                            && target.path("id").asInt() == creature;
                },
                "Shock does not target the face-down creature");
        assertNoErrors();
    }

    /** Foretell exiles Doomskar face down: Sam sees that a card lies there, not which one. */
    @Test
    void faceDownCardInExileReachesForge() throws Exception {
        playUntilSamHolds("30 Mountain\n30 Doomskar\n", "exile", text -> text.startsWith("Priority: Sam"));
        JsonNode card = faceDownCard("exile");
        assertTrue(card.path("hidden").asBoolean(), "a foretold card is hidden from the opponent: " + card);
        assertNotNamed("Doomskar");

        click(card.path("id").asInt());
        Thread.sleep(500); // time for an error that must not come
        assertNoErrors(); // Forge ignores the click: nothing to do with this card now
        int prompts = sam.ofType("prompt").size();
        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        waitFor(() -> sam.ofType("prompt").size() > prompts, "the prompt no longer works after the click");
    }

    // ------------------------------------------------------------------ helpers

    /** Both bots play until Sam gets a matching prompt while Alex has a face-down card in this zone. */
    private void playUntilSamHolds(String alexDeck, String zone, Predicate<String> prompt) throws Exception {
        alex.msg(
                "type",
                "createRoom",
                "playerName",
                "Alex",
                "opponent",
                "human",
                "aiDeck",
                null,
                "aiLevel",
                null,
                "mode",
                "constructed",
                "seats",
                null);
        String code = alex.await("joined", m -> true, SHORT).path("roomCode").asText();
        sam.msg("type", "joinRoom", "code", code, "playerName", "Sam");
        sam.await("joined", m -> true, SHORT);
        alex.msg("type", "setDeck", "deck", alexDeck);
        sam.msg("type", "setDeck", "deck", "30 Mountain\n30 Shock\n");
        for (TestClient bot : List.of(alex, sam)) {
            bot.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
            bot.autoPlay = true;
            bot.playCards = true;
        }
        // Sam keeps its Shocks: with some shuffles it cast them all before Alex had a face-down creature.
        sam.onlyLands = true;
        sam.holdAtPrompt = text -> faceDownCard(zone) != null && prompt.test(text);
        alex.msg("type", "setReady", "ready", true);
        sam.msg("type", "setReady", "ready", true);
        // A bot only acts while something waits for it, so a second thread waits for a message that never comes.
        Thread alexPlays = new Thread(() -> {
            try {
                alex.await("never", m -> false, Duration.ofSeconds(90));
            } catch (InterruptedException | AssertionError e) {
                // Expected: Alex hears nothing more while Sam decides.
            }
        });
        alexPlays.setDaemon(true); // ends with the test
        alexPlays.start();
        sam.await("prompt", m -> !sam.autoPlay, Duration.ofSeconds(60));
        Thread.sleep(300); // the state and selection that belong to the prompt
    }

    private JsonNode last(String type) {
        List<JsonNode> all = sam.ofType(type);
        return all.isEmpty() ? TestClient.JSON.createObjectNode() : all.get(all.size() - 1);
    }

    private JsonNode player(boolean you) {
        JsonNode state = last("state").path("state");
        for (JsonNode p : state.path("players")) {
            if ((p.path("id").asInt() == state.path("youId").asInt()) == you) {
                return p;
            }
        }
        return TestClient.JSON.createObjectNode();
    }

    /** Alex's first face-down card in this zone as Sam sees it, or null. */
    private JsonNode faceDownCard(String zone) {
        for (JsonNode c : player(false).path(zone)) {
            if (c.path("faceDown").asBoolean()) {
                return c;
            }
        }
        return null;
    }

    private Integer handCard(String name) {
        for (JsonNode c : player(true).path("hand")) {
            if (name.equals(c.path("name").asText())) {
                return c.path("id").asInt();
            }
        }
        return null;
    }

    private boolean hasUntappedLand() {
        for (JsonNode c : player(true).path("battlefield")) {
            if (!c.path("tapped").asBoolean()) {
                return true; // Sam's deck has no other permanents
            }
        }
        return false;
    }

    private void click(int cardId) {
        sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + cardId + "}}");
    }

    /**
     * Sam may learn the name only from a copy that lies face up in a public zone: with some shuffles Alex draws
     * too few lands and discards one in the cleanup step, which is fine. Every other mention is a leak.
     */
    private void assertNotNamed(String cardName) {
        boolean publicCopy = false; // in the last state Sam got
        for (JsonNode m : List.copyOf(sam.received)) {
            if ("state".equals(m.path("type").asText())) {
                JsonNode state = m.path("state");
                HiddenInfoTest.assertFilteredFor(state);
                JsonNode rest = withoutPublicCopies(state, cardName);
                publicCopy = !rest.equals(state);
                assertFalse(rest.toString().contains(cardName), "Sam was told the face-down card: " + m);
            } else if (!publicCopy) {
                assertFalse(m.toString().contains(cardName), "Sam was told the face-down card: " + m);
            }
        }
    }

    /** A copy of the state without the face-up cards of this name in public zones. */
    private static JsonNode withoutPublicCopies(JsonNode state, String cardName) {
        JsonNode copy = state.deepCopy();
        for (JsonNode player : copy.path("players")) {
            for (String zone : List.of("battlefield", "graveyard", "exile", "command")) {
                if (!player.path(zone).isArray()) {
                    continue;
                }
                ArrayNode cards = (ArrayNode) player.path(zone);
                for (int i = cards.size() - 1; i >= 0; i--) {
                    JsonNode c = cards.get(i);
                    if (cardName.equals(c.path("name").asText())
                            && !c.path("faceDown").asBoolean()
                            && !c.path("hidden").asBoolean()) {
                        cards.remove(i);
                    }
                }
            }
        }
        return copy;
    }

    private void assertNoErrors() {
        assertEquals(List.of(), sam.ofType("error"), "errors from the gateway");
    }

    private static void waitFor(BooleanSupplier condition, String message) throws InterruptedException {
        long until = System.nanoTime() + SHORT.toNanos();
        while (!condition.getAsBoolean() && System.nanoTime() < until) {
            Thread.sleep(20);
        }
        assertTrue(condition.getAsBoolean(), message);
    }
}
