package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * A blocked creature with trample (Garruk's Companion, 3/2): Forge's engine takes any split of its damage, so
 * the gateway must refuse damage to the player while the blocker (Runeclaw Bear, 2/2) has too little.
 */
@ExtendWith(TestSeed.class)
class CombatDamageTest {

    private static final Duration SHORT = Duration.ofSeconds(10);
    private static final String BLOCK_PROMPT = "Select creatures to block";

    @Test
    void trampleDamageNeedsLethalDamageOnTheBlockerFirst() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient attacker = TestClient.connect(port);
        TestClient defender = TestClient.connect(port);
        try {
            startGame(attacker, defender);
            // The attacker waits for a blocker: with some shuffles the defender draws its second land late,
            // and attacks before that would end the game before any block.
            defender.await("state", CombatDamageTest::hasUntappedCreature, Duration.ofSeconds(60));
            attacker.attacks = true;
            defender.await("prompt", m -> m.path("text").asText().startsWith(BLOCK_PROMPT), Duration.ofSeconds(60));
            Thread.sleep(300); // the selection that belongs to the prompt
            List<JsonNode> selections = defender.ofType("selection");
            int blocker = selections
                    .get(selections.size() - 1)
                    .path("actionableIds")
                    .path(0)
                    .asInt();
            defender.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + blocker + "}}");
            Thread.sleep(300);
            defender.autoPlay = true; // from here on it only passes priority
            playInBackground(defender);
            defender.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
            JsonNode question = attacker.await("request", CombatDamageTest::isDistribute, SHORT);
            int id = question.path("requestId").asInt();
            JsonNode request = question.path("request");
            assertEquals(3, request.path("total").asInt());
            assertEquals(2, request.path("targets").size(), "the blocker and the player: " + request);
            assertEquals(
                    blocker,
                    request.path("targets").path(0).path("ref").path("id").asInt());
            assertEquals("[2,null]", request.path("lethal").toString());
            assertEquals("[2,1]", request.path("suggested").toString());
            int life = lifeOfOpponent(attacker);
            int unblocked = unblockedPower(attacker); // the bot attacks with all its creatures

            split(attacker, id, 1, 2);
            JsonNode error = attacker.await("error", m -> true, SHORT);
            assertEquals("invalid_reply", error.path("code").asText());
            assertTrue(error.path("text").asText().contains("Runeclaw Bear must get at least 2"), error.toString());

            split(attacker, id, 2, 1); // the question is still open
            long until = System.nanoTime() + SHORT.toNanos();
            while (lifeOfOpponent(attacker) == life && System.nanoTime() < until) {
                Thread.sleep(20);
            }
            assertEquals(life - 1 - unblocked, lifeOfOpponent(attacker));
        } finally {
            attacker.close();
            defender.close();
            server.stop();
        }
    }

    private static void startGame(TestClient attacker, TestClient defender) throws Exception {
        attacker.msg(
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
        String code =
                attacker.await("joined", m -> true, SHORT).path("roomCode").asText();
        defender.msg("type", "joinRoom", "code", code, "playerName", "Sam");
        defender.await("joined", m -> true, SHORT);
        attacker.msg("type", "setDeck", "deck", "26 Forest\n34 Garruk's Companion\n");
        defender.msg("type", "setDeck", "deck", "26 Forest\n34 Runeclaw Bear\n");
        for (TestClient bot : List.of(attacker, defender)) {
            bot.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
            bot.autoPlay = true;
            bot.playCards = true;
        }
        defender.attacks = false; // its creatures stay untapped to block
        attacker.attacks = false; // until the defender has a blocker
        defender.holdAtPrompt = text -> text.startsWith(BLOCK_PROMPT);
        attacker.holdAtRequest = "distribute";
        attacker.msg("type", "setReady", "ready", true);
        defender.msg("type", "setReady", "ready", true);
        playInBackground(attacker);
    }

    /** A bot only acts while something waits for it (TestClient.await), so this waits for a message that never comes. */
    private static void playInBackground(TestClient bot) {
        Thread thread = new Thread(() -> {
            try {
                bot.await("never", m -> false, Duration.ofSeconds(90));
            } catch (InterruptedException | AssertionError e) {
                // Expected: the bot is quiet while the other player decides.
            }
        });
        thread.setDaemon(true); // ends with the test
        thread.start();
    }

    /** The receiver has an untapped creature on the battlefield. */
    private static boolean hasUntappedCreature(JsonNode message) {
        JsonNode state = message.path("state");
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() != state.path("youId").asInt()) {
                continue;
            }
            for (JsonNode c : p.path("battlefield")) {
                if (!c.path("power").isNull() && !c.path("tapped").asBoolean()) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Power of the attackers nobody blocks, from the receiver's last state. */
    private static int unblockedPower(TestClient bot) {
        List<JsonNode> states = bot.ofType("state");
        JsonNode state = states.get(states.size() - 1).path("state");
        int sum = 0;
        for (JsonNode a : state.path("combat").path("attackers")) {
            if (a.path("blockerIds").isEmpty()) {
                sum += power(state, a.path("attackerId").asInt());
            }
        }
        return sum;
    }

    private static int power(JsonNode state, int cardId) {
        for (JsonNode p : state.path("players")) {
            for (JsonNode c : p.path("battlefield")) {
                if (c.path("id").asInt() == cardId) {
                    return c.path("power").asInt();
                }
            }
        }
        throw new AssertionError("attacker " + cardId + " not on the battlefield: " + state);
    }

    private static boolean isDistribute(JsonNode message) {
        return "distribute".equals(message.path("request").path("kind").asText());
    }

    private static void split(TestClient bot, int requestId, int... amounts) {
        ObjectNode reply =
                TestClient.JSON.createObjectNode().put("type", "reply").put("requestId", requestId);
        ArrayNode values = reply.putObject("value").put("kind", "amounts").putArray("amounts");
        for (int n : amounts) {
            values.add(n);
        }
        bot.send(reply);
    }

    private static int lifeOfOpponent(TestClient bot) {
        List<JsonNode> states = bot.ofType("state");
        JsonNode state = states.get(states.size() - 1).path("state");
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() != state.path("youId").asInt()) {
                return p.path("life").asInt();
            }
        }
        throw new AssertionError("no opponent in " + state);
    }
}
