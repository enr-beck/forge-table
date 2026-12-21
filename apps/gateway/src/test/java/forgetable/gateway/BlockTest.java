package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import java.util.function.Predicate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Declaring blockers: a click on a creature shows up as a block at once, before OK confirms it, and a second
 * click takes it back. The attacking player sees a block only once it is confirmed.
 * (Forge keeps unconfirmed blocks apart: CombatView.getPlannedBlockers.)
 */
@ExtendWith(TestSeed.class)
class BlockTest {

    /** One-mana creatures, so that both players have one early, whatever the shuffle. */
    private static final String DECK = "30 Mountain\n30 Raging Goblin\n";

    private static final Duration SHORT = Duration.ofSeconds(10);

    @Test
    void clickedBlockerIsShownToTheBlockingPlayerBeforeItIsConfirmed() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient attacker = TestClient.connect(port);
        TestClient defender = TestClient.connect(port);
        try {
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
            Predicate<String> blockPrompt = text -> text.startsWith("Select creatures to block");
            defender.holdAtPrompt = blockPrompt;
            defender.attacks = false; // otherwise it may win before it ever has to block
            for (TestClient bot : List.of(attacker, defender)) {
                bot.msg("type", "setDeck", "deck", DECK);
                bot.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
                bot.autoPlay = true;
                bot.playCards = true;
            }
            attacker.msg("type", "setReady", "ready", true);
            defender.msg("type", "setReady", "ready", true);
            Thread attackerPlays = new Thread(() -> playInBackground(attacker));
            attackerPlays.setDaemon(true); // ends with the test
            attackerPlays.start();
            defender.await("prompt", m -> blockPrompt.test(m.path("text").asText()), Duration.ofSeconds(60));
            Thread.sleep(300); // the selection and state that belong to the prompt

            List<JsonNode> selections = defender.ofType("selection");
            int blocker = selections
                    .get(selections.size() - 1)
                    .path("actionableIds")
                    .path(0)
                    .asInt();

            click(defender, blocker);
            awaitBlocks(defender, blocker, true, "the click did not show up as a block");
            click(defender, blocker);
            awaitBlocks(defender, blocker, false, "the second click did not take the block back");
            click(defender, blocker);
            awaitBlocks(defender, blocker, true, "the third click did not show up as a block");
            Thread.sleep(300); // time for a state that must not come
            for (JsonNode m : attacker.ofType("state")) {
                assertFalse(blocks(m.path("state"), blocker), "the attacker saw a block that was not confirmed");
            }
            attacker.autoPlay = false; // stay in the declare blockers step
            defender.send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
            awaitBlocks(attacker, blocker, true, "the attacker did not see the confirmed block");
        } finally {
            attacker.close();
            defender.close();
            server.stop();
        }
    }

    /** A bot only acts while something waits for it (TestClient.await), so this waits for a message that never comes. */
    private static void playInBackground(TestClient bot) {
        try {
            bot.await("never", m -> false, Duration.ofSeconds(90));
        } catch (InterruptedException | AssertionError e) {
            // Expected: the bot is quiet while the other player decides.
        }
    }

    private static void click(TestClient bot, int cardId) {
        bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + cardId + "}}");
    }

    private static void awaitBlocks(TestClient bot, int blocker, boolean expected, String message) throws Exception {
        awaitState(bot, s -> blocks(s, blocker) == expected, message);
    }

    /** Waits until the newest state matches. */
    private static void awaitState(TestClient bot, Predicate<JsonNode> condition, String message) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        boolean matches = false;
        while (!matches && System.nanoTime() < deadline) {
            Thread.sleep(50);
            List<JsonNode> states = bot.ofType("state");
            matches = condition.test(states.get(states.size() - 1).path("state"));
        }
        assertTrue(matches, message);
    }

    private static boolean blocks(JsonNode state, int cardId) {
        for (JsonNode attacker : state.path("combat").path("attackers")) {
            for (JsonNode id : attacker.path("blockerIds")) {
                if (id.asInt() == cardId) {
                    return true;
                }
            }
        }
        return false;
    }
}
