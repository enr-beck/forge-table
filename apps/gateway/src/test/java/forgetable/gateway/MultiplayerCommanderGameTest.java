package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * A Commander room with four seats over the wire (phase 050): two bots take two seats, the host fills the other two
 * with Forge's AI, and Forge starts one game for all four: 40 life each, every commander in its owner's command zone.
 * The game goes on through several turns; a bot that concedes leaves the others playing. The bots play passively
 * (TestClient.autoPlay), so the test passes with any draw.
 */
@ExtendWith(TestSeed.class)
class MultiplayerCommanderGameTest {

    private static final String KRENKO = "Krenko, Mob Boss";
    private static final String OMNATH = "Omnath, Locus of Mana";

    @Test
    void fourPlayersTwoBotsAndTwoAiPlayOneCommanderGame() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        try {
            TestClient host = TestClient.connect(port);
            host.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Host",
                    "opponent",
                    "human",
                    "aiDeck",
                    null,
                    "aiLevel",
                    null,
                    "mode",
                    "commander",
                    "seats",
                    4);
            String code = host.await("joined", m -> true, Duration.ofSeconds(10))
                    .path("roomCode")
                    .asText();
            TestClient guest = TestClient.connect(port);
            guest.msg("type", "joinRoom", "code", code, "playerName", "Guest");
            assertEquals(
                    1,
                    guest.await("joined", m -> true, Duration.ofSeconds(10))
                            .path("seat")
                            .asInt());

            // Only the host may fill seats; then the two free seats get Forge's AI with a commander deck each.
            guest.msg("type", "fillWithAi");
            assertEquals(
                    "not_host",
                    guest.await("error", m -> true, Duration.ofSeconds(10))
                            .path("code")
                            .asText());
            host.msg("type", "fillWithAi");
            JsonNode room = host.await(
                    "room", m -> m.path("seats").path(3).path("kind").asText().equals("ai"), Duration.ofSeconds(60));
            assertEquals(4, room.path("seats").size(), room.toString());
            assertEquals("lobby", room.path("phase").asText(), "the bots have not confirmed their decks yet");

            host.msg("type", "setDeck", "deck", "99 Mountain\nCommander\n1 " + KRENKO);
            guest.msg("type", "setDeck", "deck", "99 Forest\nCommander\n1 " + OMNATH);
            assertTrue(host.await("deckResult", m -> true, Duration.ofSeconds(10))
                    .path("ok")
                    .asBoolean());
            assertTrue(guest.await("deckResult", m -> true, Duration.ofSeconds(10))
                    .path("ok")
                    .asBoolean());
            host.autoPlay = true;
            guest.autoPlay = true;
            host.msg("type", "setReady", "ready", true);
            guest.msg("type", "setReady", "ready", true);

            JsonNode start = guest.await(
                            "state",
                            m -> m.path("state").path("players").size() == 4
                                    && allHaveLibraries(m.path("state").path("players")),
                            Duration.ofSeconds(90))
                    .path("state");
            Set<Integer> ids = new HashSet<>();
            int guestId = start.path("youId").asInt();
            for (JsonNode p : start.path("players")) {
                ids.add(p.path("id").asInt());
                // Forge's starting life for Commander does not depend on the player count.
                assertEquals(40, p.path("life").asInt(), p.toString());
                JsonNode commanders = p.path("commanders");
                assertTrue(commanders.size() == 1 || commanders.size() == 2, p.toString());
                List<String> commandZone = p.path("command").findValuesAsText("name");
                for (JsonNode commander : commanders) {
                    assertTrue(commandZone.contains(commander.path("name").asText()), p.toString());
                }
                if (p.path("id").asInt() == guestId) {
                    assertEquals(List.of(OMNATH), commanders.findValuesAsText("name"));
                } else {
                    // Another player's hand: only its size, never its cards (more in HiddenInfoTest).
                    assertEquals(0, p.path("hand").size(), p.toString());
                }
            }
            assertEquals(4, ids.size(), start.toString());

            // Every player takes a turn (turn numbers count all players' turns): the game goes round the table.
            Set<Integer> active = new HashSet<>();
            guest.await(
                    "state",
                    m -> {
                        JsonNode s = m.path("state");
                        if (s.path("activePlayerId").isInt()) {
                            active.add(s.path("activePlayerId").asInt());
                        }
                        return s.path("turn").asInt() >= 5;
                    },
                    GameHarness.timeout());
            assertEquals(ids, active, "every player had a turn");

            // The host concedes: the game goes on for the other three, no game over.
            int turnAtConcede = guest.lastState().path("turn").asInt();
            host.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            guest.await("state", m -> m.path("state").path("turn").asInt() > turnAtConcede + 1, GameHarness.timeout());
            assertFalse(guest.lastState().path("gameOver").asBoolean(), "the game goes on");
            assertTrue(guest.ofType("gameOver").isEmpty(), guest.tail());
            int hostId = start.path("players").path(0).path("id").asInt();
            assertTrue(outOf(guest.lastState(), hostId), "the others see the host as out");

            // The host keeps watching (phase 050): states keep coming, with the host marked as out.
            JsonNode watched = host.await(
                            "state",
                            m -> m.path("state").path("turn").asInt() > turnAtConcede + 1,
                            GameHarness.timeout())
                    .path("state");
            assertTrue(outOf(watched, watched.path("youId").asInt()), watched.toString());
            assertTrue(host.ofType("gameOver").isEmpty(), host.tail());

            // Leaving does not change the game for the others.
            host.msg("type", "leaveRoom");
            int turnAtLeave = guest.lastState().path("turn").asInt();
            guest.await("state", m -> m.path("state").path("turn").asInt() > turnAtLeave + 1, GameHarness.timeout());
            assertFalse(guest.lastState().path("gameOver").asBoolean(), "the game goes on");

            guest.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            host.close();
            guest.close();
        } finally {
            server.stop();
        }
    }

    private static boolean outOf(JsonNode state, int playerId) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == playerId) {
                return p.path("out").asBoolean();
            }
        }
        throw new AssertionError("no player " + playerId + " in " + state);
    }

    private static boolean allHaveLibraries(JsonNode players) {
        for (JsonNode p : players) {
            if (p.path("librarySize").asInt() == 0) {
                return false;
            }
        }
        return true;
    }
}
