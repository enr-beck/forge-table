package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.player.Player;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * A player leaves the game while Forge's menu "which ability of this card?" is open: by conceding, by leaving the room
 * or because the connection is gone. The menu holds up the thread that handles the player's clicks, and the concede
 * used to wait behind it for the whole answer time (FT_REPLY_TIMEOUT_SECONDS, 900 here). The menu must close without
 * playing the card, and the questions of the other players stay open.
 */
@ExtendWith(TestSeed.class)
class LeaveWithOpenMenuTest {

    /** Far below the answer time, enough for a slow machine. */
    private static final Duration SOON = Duration.ofSeconds(10);

    private static final String CAVE = "Forgotten Cave";
    private static final String CONCEDE = "{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}";

    @Test
    void concedeEndsTheGameAtOnce() throws Exception {
        try (Scenario s = Scenario.start("ability-choice")) {
            s.click(s.card(CAVE));
            JsonNode menu = s.awaitRequest("choose");
            s.bot.send(CONCEDE);
            s.bot.await("gameOver", m -> true, SOON);
            s.bot.await("requestCancelled", m -> m.path("requestId").equals(menu.path("requestId")), SOON);
            s.settle();
            assertCaveNotPlayed(s.bot);
            assertEquals(List.of(CAVE, CAVE), Scenario.names(s.me(), "hand"));
            s.assertNoCrash();
        }
    }

    /** Click and concede arrive together: the menu opens only when the concede is already waiting behind it. */
    @Test
    void concedeRightBehindTheClickEndsTheGameAtOnce() throws Exception {
        try (Scenario s = Scenario.start("ability-choice")) {
            s.click(s.card(CAVE));
            s.bot.send(CONCEDE);
            s.bot.await("gameOver", m -> true, SOON);
            s.settle();
            assertCaveNotPlayed(s.bot);
            s.assertNoCrash();
        }
    }

    @Test
    void leavingTheRoomEndsTheGameAtOnce() throws Exception {
        try (Scenario s = Scenario.start("ability-choice")) {
            FuzzSpectator watcher = s.watch();
            s.click(s.card(CAVE));
            s.awaitRequest("choose");
            s.bot.msg("type", "leaveRoom");
            watcher.client.await("gameOver", m -> true, SOON);
            assertCaveNotPlayed(watcher.client);
            s.assertNoCrash();
        }
    }

    @Test
    void aLostConnectionEndsTheGameAfterTheGracePeriod() throws Exception {
        try (Scenario s = Scenario.start("ability-choice", GameHarness.settings(1))) {
            FuzzSpectator watcher = s.watch();
            s.click(s.card(CAVE));
            s.awaitRequest("choose");
            s.drop();
            watcher.client.await("gameOver", m -> true, SOON);
            assertCaveNotPlayed(watcher.client);
            s.assertNoCrash();
        }
    }

    /** Three seats: the player with the open menu concedes, the other two play on. */
    @Test
    void withThreePlayersTheOthersPlayOn() throws Exception {
        try (Table t = new Table()) {
            t.openMenu();
            t.alex.send(CONCEDE);
            t.sam.await("state", m -> isOut(m, t.alexId), SOON);
            t.sam.resume(); // passes, so that the turn gets to the next player
            JsonNode next = t.sam.await(
                            "state", m -> m.path("state").path("activePlayerId").asInt(t.alexId) != t.alexId, SOON)
                    .path("state");
            assertFalse(next.path("gameOver").asBoolean(), next.toString());
            assertTrue(player(next, t.alexId).path("out").asBoolean(), next.toString());
            assertCaveNotPlayed(t.sam);
        }
    }

    /** Three seats: somebody else concedes. The open menu stays open, and its answer still counts. */
    @Test
    void theQuestionsOfTheOthersStayOpen() throws Exception {
        try (Table t = new Table()) {
            JsonNode menu = t.openMenu();
            t.sam.send(CONCEDE);
            // The clients hear of it only after the answer (Forge waits in the middle of Alex's click), so ask Forge
            Player sam = ForgeAccess.human(t.server, t.samToken).getPlayer();
            long until = System.nanoTime() + SOON.toNanos();
            while (!sam.hasLost() && System.nanoTime() < until) {
                Thread.sleep(20);
            }
            assertTrue(sam.hasLost(), "Sam's concede waits for Alex's answer");
            assertTrue(
                    t.alex.ofType("requestCancelled").stream()
                            .noneMatch(m -> m.path("requestId").equals(menu.path("requestId"))),
                    "the menu was closed: " + t.alex.tail());

            int land = Scenario.option(menu, "Play land");
            t.alex.send("{\"type\":\"reply\",\"requestId\":" + menu.path("requestId")
                    + ",\"value\":{\"kind\":\"indices\",\"indices\":[" + land + "]}}");
            t.alex.await(
                    "state",
                    m -> Scenario.names(player(m.path("state"), t.alexId), "battlefield")
                            .contains(CAVE),
                    SOON);
            t.alex.await("state", m -> isOut(m, t.samId), SOON);
        }
    }

    /** A Commander room with Alex (the menu), Sam and Forge's AI, on the board of ability-choice-multiplayer. */
    private static final class Table implements AutoCloseable {

        private final GatewayServer server = GameHarness.startServer(
                GameHarness.settings(120).withStartState(Scenario.file("ability-choice-multiplayer")));
        final TestClient alex;
        final TestClient sam;
        final int alexId;
        final int samId;
        final String samToken;

        Table() throws Exception {
            int port = server.start("127.0.0.1", 0);
            alex = TestClient.connect(port);
            alex.send("{\"type\":\"createRoom\",\"playerName\":\"Alex\",\"opponent\":\"human\",\"aiDeck\":null,"
                    + "\"aiLevel\":null,\"mode\":\"commander\",\"seats\":3}");
            String code = alex.await("joined", m -> true, SOON).path("roomCode").asText();
            sam = TestClient.connect(port);
            sam.msg("type", "joinRoom", "code", code, "playerName", "Sam");
            samToken = sam.await("joined", m -> true, SOON).path("token").asText();
            for (TestClient c : List.of(alex, sam)) {
                c.msg("type", "setDeck", "deck", "99 Mountain\nCommander\n1 Krenko, Mob Boss");
                c.await("deckResult", m -> m.path("ok").asBoolean(), SOON);
                c.msg("type", "setReady", "ready", true);
            }
            // Forge may show notices at the start ("AI can't play these cards well"): the bots close them, and hold as
            // soon as Alex has priority on the prepared board.
            alex.holdAtPrompt = text -> text.startsWith("Priority: Alex");
            alex.autoPlay = true;
            sam.autoPlay = true;
            alex.msg("type", "fillWithAi");
            long until = System.nanoTime() + Duration.ofSeconds(30).toNanos();
            while (alex.autoPlay && System.nanoTime() < until) {
                Thread.sleep(20);
            }
            assertFalse(alex.autoPlay, "Alex never had priority: " + alex.tail());
            sam.autoPlay = false;
            JsonNode state = alex.await(
                            "state",
                            m -> Scenario.names(
                                            player(
                                                    m.path("state"),
                                                    m.path("state")
                                                            .path("youId")
                                                            .asInt()),
                                            "hand")
                                    .contains(CAVE),
                            SOON)
                    .path("state");
            alexId = state.path("youId").asInt();
            samId = sam.await("state", m -> true, SOON)
                    .path("state")
                    .path("youId")
                    .asInt();
        }

        /** Alex clicks a Cave; returns Forge's question. */
        JsonNode openMenu() throws Exception {
            JsonNode hand = player(alex.lastState(), alexId).path("hand");
            alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":"
                    + hand.get(0).path("id") + "}}");
            // sourceId: the menu at a card, not a notice from the start
            return alex.await("request", m -> m.path("request").path("sourceId").isInt(), SOON);
        }

        @Override
        public void close() {
            alex.close();
            sam.close();
            server.stop();
        }
    }

    private static boolean isOut(JsonNode message, int playerId) {
        return player(message.path("state"), playerId).path("out").asBoolean();
    }

    private static JsonNode player(JsonNode state, int id) {
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == id) {
                return p;
            }
        }
        throw new AssertionError("no player " + id + " in " + state);
    }

    /** Neither the land drop nor cycling happened: no Cave on the table, on the stack or in the game log. */
    private static void assertCaveNotPlayed(TestClient client) {
        for (JsonNode m : client.ofType("state")) {
            JsonNode state = m.path("state");
            assertEquals(0, state.path("stack").size(), "something was activated: " + state);
            for (JsonNode p : state.path("players")) {
                assertFalse(Scenario.names(p, "battlefield").contains(CAVE), "land played: " + state);
                assertFalse(Scenario.names(p, "graveyard").contains(CAVE), "land cycled: " + state);
            }
        }
        for (JsonNode m : client.ofType("gameLog")) {
            assertFalse(m.toString().contains(CAVE), m.toString());
        }
    }
}
