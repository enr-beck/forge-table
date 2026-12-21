package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.card.Card;
import forge.game.zone.ZoneType;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 032: surveil 2 asks for "any number of cards" for the graveyard. The gateway turned that into "3 of 2",
 * so no answer was accepted and the game stood still.
 */
@ExtendWith(TestSeed.class)
class SurveilTest {

    private static final Duration WAIT = Duration.ofSeconds(20);
    private static final String CURATE = "30 Island\n30 Curate\n"; // surveil 2, then draw a card

    @Test
    void oneCardToTheGraveyard() throws Exception {
        play((bot, requestId, human) -> {
            List<Integer> before = ids(human, ZoneType.Library);
            bot.send("{\"type\":\"reply\",\"requestId\":" + requestId
                    + ",\"value\":{\"kind\":\"indices\",\"indices\":[0]}}");
            ScryTest.awaitInHand(bot, before.get(1)); // the other one stays on top and is drawn
            assertTrue(ids(human, ZoneType.Graveyard).contains(before.get(0)));
            assertEquals(before.subList(2, before.size()), ids(human, ZoneType.Library));
        });
    }

    /** No answer (here: the player concedes while the question is open): Forge goes on, the game ends. */
    @Test
    void withoutAnAnswerForgeGoesOn() throws Exception {
        play((bot, requestId, human) -> {
            bot.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            bot.await("requestCancelled", m -> true, WAIT);
            bot.await("gameOver", m -> true, WAIT);
        });
    }

    private interface Scene {
        void run(TestClient bot, int requestId, PlayerControllerHuman human) throws Exception;
    }

    /** Vs AI: the bot plays until the first surveil asks its question, then the scene answers it. */
    private static void play(Scene scene) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        try {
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
            String token = bot.await("joined", m -> true, WAIT).path("token").asText();
            bot.msg("type", "setDeck", "deck", CURATE);
            bot.await("deckResult", m -> m.path("ok").asBoolean(), WAIT);
            bot.autoPlay = true;
            bot.playCards = true;
            bot.holdAtRequest = "order";
            bot.msg("type", "setReady", "ready", true);

            JsonNode question = bot.await(
                    "request",
                    m -> "order".equals(m.path("request").path("kind").asText()),
                    Duration.ofSeconds(60));
            JsonNode request = question.path("request");
            assertEquals(2, request.path("items").size());
            assertEquals(0, request.path("min").asInt(), "none is allowed");
            assertEquals(2, request.path("max").asInt(), "both are allowed");
            scene.run(bot, question.path("requestId").asInt(), ForgeAccess.human(server, token));
        } finally {
            bot.close();
            server.stop();
        }
    }

    private static List<Integer> ids(PlayerControllerHuman human, ZoneType zone) {
        List<Integer> ids = new ArrayList<>();
        for (Card c : human.getPlayer().getCardsIn(zone)) {
            ids.add(c.getId());
        }
        return ids;
    }
}
