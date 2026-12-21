package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/**
 * dev.sh --scenario (phase 058): with FT_SCENARIO_GUIDE the gateway names its start-state file in welcome and starts
 * it against Forge's AI on startScenario, without deck or ready; without the setting it offers nothing.
 */
class ScenarioStartTest {

    @Test
    void startScenarioOpensTheBoardAtOnceWithItsGuide() throws Exception {
        GatewayServer server = GameHarness.startServer(
                GameHarness.settings(120).withStartState(Scenario.file("block")).withScenarioGuide());
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        bot.autoPlay = true; // passes every priority and answers questions with the first option
        try {
            JsonNode welcome = bot.ofType("welcome").get(0);
            assertEquals("block", welcome.path("scenario").path("name").asText());
            // block.txt has no Goal/Try/Expect labels: its whole comment block is the goal.
            assertTrue(
                    welcome.path("scenario").path("goal").asText().startsWith("Declaring blockers"),
                    welcome.toString());

            bot.msg("type", "startScenario", "playerName", "Bot");
            bot.await("joined", m -> true, Duration.ofSeconds(10));
            JsonNode room = bot.await("room", m -> true, Duration.ofSeconds(10));
            assertEquals("block", room.path("scenario").path("name").asText());
            assertEquals("Scenario (AI)", room.path("seats").get(1).path("name").asText());

            JsonNode state = bot.await(
                            "state",
                            m -> m.path("state").path("players").size() == 2
                                    && hasCard(you(m.path("state")), "battlefield", "Llanowar Elves"),
                            Duration.ofSeconds(30))
                    .path("state");
            assertEquals("Bot", you(state).path("name").asText());
        } finally {
            bot.close();
            server.stop();
        }
    }

    @Test
    void withoutTheGuideSettingNothingIsOffered() throws Exception {
        // Screenshots and tests start their rooms themselves: the board applies, but no guide and no quick start.
        GatewayServer server =
                GameHarness.startServer(GameHarness.settings(120).withStartState(Scenario.file("block")));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        try {
            assertTrue(bot.ofType("welcome").get(0).path("scenario").isNull());
            bot.msg("type", "startScenario", "playerName", "Bot");
            assertEquals(
                    "no_scenario",
                    bot.await("error", m -> true, Duration.ofSeconds(10))
                            .path("code")
                            .asText());
        } finally {
            bot.close();
            server.stop();
        }
    }

    private static JsonNode you(JsonNode state) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                return p;
            }
        }
        throw new AssertionError("no own player in " + state);
    }

    private static boolean hasCard(JsonNode player, String zone, String name) {
        for (JsonNode c : player.path(zone)) {
            if (name.equals(c.path("name").asText())) {
                return true;
            }
        }
        return false;
    }
}
