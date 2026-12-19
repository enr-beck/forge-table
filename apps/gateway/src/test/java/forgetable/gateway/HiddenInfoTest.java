package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.card.Card;
import forge.game.zone.ZoneType;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Hidden information must never reach the client. Checked on every state message of a real game:
 * no library contents, no opponent hand cards, no details of hidden cards, own hand complete.
 */
@ExtendWith(TestSeed.class)
class HiddenInfoTest {

    private static final String[] DETAIL_FIELDS = {
        "name", "manaCost", "typeLine", "text", "power", "toughness", "loyalty", "setCode", "imageKey", "attachedToId"
    };

    @Test
    void everyStateIsFilteredForThePlayer() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();
        assertFalse(t.ofType("state").isEmpty(), "no state received");

        for (JsonNode message : t.ofType("state")) {
            assertFilteredFor(message.path("state"));
        }
    }

    /**
     * Phase 009: visible cards carry an image id that the gateway resolved to a Scryfall URL through
     * Forge; hidden and face-down cards never do (assertFilteredFor checks those on every state).
     */
    @Test
    void visibleCardsHaveScryfallImageKeys() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();
        List<String> keys = new ArrayList<>();
        for (JsonNode message : t.ofType("state")) {
            collectImageKeys(message.path("state"), keys);
        }
        assertFalse(keys.isEmpty(), "no visible card had an imageKey");
        for (String key : keys) {
            assertTrue(key.matches("[0-9a-f]{32}"), "imageKey format: " + key);
            String url = GameHarness.IMAGES.urlFor(key);
            assertNotNull(url, "imageKey not registered: " + key);
            assertTrue(url.startsWith("https://api.scryfall.com/cards/") && url.contains("format=image"), url);
        }
    }

    /**
     * Phase 025: visible cards carry their keywords with Forge's explanation (the bot's red-aggro has haste
     * creatures, Forge's green-stompy trample); hidden ones carry none (assertFilteredFor checks that on every state).
     */
    @Test
    void visibleCardsExplainTheirKeywords() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();
        List<String> seen = new ArrayList<>();
        for (JsonNode message : t.ofType("state")) {
            collectKeywords(message.path("state"), seen);
        }
        assertFalse(seen.isEmpty(), "no visible card had a keyword");
        for (String entry : seen) {
            assertFalse(entry.startsWith("|"), "keyword without title: " + entry);
        }
        assertTrue(seen.stream().anyMatch(e -> e.matches("[^|]+\\|.+")), "no keyword with an explanation: " + seen);
    }

    private static void collectKeywords(JsonNode node, List<String> out) {
        if (node.isObject()) {
            if (node.has("hidden") && !node.path("hidden").asBoolean()) {
                for (JsonNode k : node.path("keywords")) {
                    out.add(k.path("title").asText() + "|" + k.path("reminder").asText());
                }
            }
            node.elements().forEachRemaining(n -> collectKeywords(n, out));
        } else if (node.isArray()) {
            node.forEach(n -> collectKeywords(n, out));
        }
    }

    /**
     * Phase 011: your own deck colours are there from the start; the opponent's only once one of their
     * cards was visible to you (Bot: red-aggro, AI: green-stompy).
     */
    @Test
    void opponentColorsOnlyFromCardsSeen() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();
        boolean cardSeen = false;
        String last = "";
        for (JsonNode message : t.ofType("state")) {
            JsonNode state = message.path("state");
            int you = state.path("youId").asInt();
            for (JsonNode player : state.path("players")) {
                if (player.path("id").asInt() == you) {
                    assertEquals("R", player.path("colors").asText(), "own deck colours");
                    continue;
                }
                int opponent = player.path("id").asInt();
                cardSeen |= showsCardOf(state, opponent);
                last = player.path("colors").asText();
                assertTrue(cardSeen || last.isEmpty(), "opponent colours leaked before any card was seen: " + last);
            }
        }
        assertEquals("G", last, "colours shown by the AI's cards");
    }

    /**
     * Phase 020: a tip goes only to the player who asked, and names a card that player can see. The opponent
     * learns that there was a tip, once per prompt and without any detail. Asking at the wrong time does nothing.
     */
    @Test
    void aTipGoesOnlyToThePlayerWhoAsked() throws Exception {
        String askTip = "{\"type\":\"action\",\"action\":{\"kind\":\"askTip\"}}";
        Duration wait = Duration.ofSeconds(60);
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient alex = TestClient.connect(port);
        TestClient sam = TestClient.connect(port);
        try {
            alex.msg("type", "createRoom", "playerName", "Alex", "opponent", "human", "aiDeck", null, "aiLevel", null);
            String code = alex.await("joined", m -> true, wait).path("roomCode").asText();
            sam.msg("type", "joinRoom", "code", code, "playerName", "Sam");
            sam.await("joined", m -> true, wait);
            for (TestClient c : List.of(alex, sam)) {
                c.msg("type", "setDeck", "deck", GameHarness.deck("backup/red-aggro.txt"));
                c.await("deckResult", m -> m.path("ok").asBoolean(), wait);
                c.autoPlay = true;
            }
            alex.holdAtPrompt = text -> text.matches("(?s)Priority: Alex.*Turn: \\d+ \\(Alex\\).*Phase: Main.*");
            alex.msg("type", "setReady", "ready", true);
            sam.msg("type", "setReady", "ready", true);
            alex.await("buttons", m -> m.path("tip").asBoolean(), wait);

            sam.send(askTip); // Sam is not asked for anything now
            alex.send(askTip);
            JsonNode tip = alex.await("tip", m -> true, wait);
            alex.send(askTip); // the same prompt again
            alex.await("tip", m -> m != tip, wait);
            assertEquals(
                    "Alex",
                    sam.await("tipTaken", m -> true, wait).path("playerName").asText());
            Thread.sleep(300); // time for a message that must not come

            assertEquals("land", tip.path("kind").asText(), "a first turn with lands in hand: " + tip);
            List<JsonNode> states = alex.ofType("state");
            JsonNode state = states.get(states.size() - 1).path("state");
            boolean inHand = false;
            for (JsonNode player : state.path("players")) {
                for (JsonNode card : player.path("hand")) {
                    inHand |= card.path("id").asInt() == tip.path("cardId").asInt()
                            && card.path("name")
                                    .asText()
                                    .equals(tip.path("cardName").asText());
                }
            }
            assertTrue(inHand, "the tip names a card of the own hand: " + tip);
            assertEquals(List.of(), sam.ofType("tip"), "the opponent must not see the tip");
            assertEquals(1, sam.ofType("tipTaken").size(), "told once per prompt");
            assertEquals(2, sam.ofType("tipTaken").get(0).size(), "only type and name");
            assertEquals(List.of(), alex.ofType("tipTaken"));
        } finally {
            alex.close();
            sam.close();
            server.stop();
        }
    }

    /**
     * Phase 022: the cards of a choice from the library go only to the player who chooses, only those Forge
     * offers, and only in the selection. The opponent gets neither the cards nor their ids.
     */
    @Test
    void cardsOfALibraryChoiceGoOnlyToThePlayerWhoChooses() throws Exception {
        Duration wait = Duration.ofSeconds(60);
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient alex = TestClient.connect(port);
        TestClient sam = TestClient.connect(port);
        try {
            alex.msg("type", "createRoom", "playerName", "Alex", "opponent", "human", "aiDeck", null, "aiLevel", null);
            String code = alex.await("joined", m -> true, wait).path("roomCode").asText();
            sam.msg("type", "joinRoom", "code", code, "playerName", "Sam");
            sam.await("joined", m -> true, wait);
            for (TestClient c : List.of(alex, sam)) {
                String deck = c == alex ? "30 Island\n30 Sleight of Hand\n" : "60 Mountain\n";
                c.msg("type", "setDeck", "deck", deck);
                c.await("deckResult", m -> m.path("ok").asBoolean(), wait);
                c.autoPlay = true;
            }
            alex.playCards = true;
            alex.holdAtPrompt = text -> LibraryChoiceTest.isChoice(text, "Sleight of Hand");
            alex.msg("type", "setReady", "ready", true);
            sam.msg("type", "setReady", "ready", true);

            JsonNode choice = alex.await("selection", m -> !m.path("shownCards").isEmpty(), wait);
            List<Integer> offered = LibraryChoiceTest.ids(choice.path("shownCards"));
            assertEquals(2, offered.size(), "Sleight of Hand looks at two cards: " + choice);
            for (JsonNode card : choice.path("shownCards")) {
                assertEquals("library", card.path("zone").asText(), "from the library: " + card);
                assertFalse(card.path("hidden").asBoolean(), "with its details: " + card);
            }
            Thread.sleep(300); // Forge's prompt is up; also time for a message that must not come
            assertNothingAbout(offered, sam);

            alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + offered.get(0) + "}}");
            alex.await("selection", m -> m != choice && isAfter(alex, m, choice), wait);
            Thread.sleep(300);
            assertNothingAbout(offered, sam);

            for (TestClient c : List.of(alex, sam)) {
                for (JsonNode m : c.ofType("state")) {
                    assertFilteredFor(m.path("state"));
                }
            }
            for (JsonNode m : alex.ofType("selection")) {
                List<Integer> shown = LibraryChoiceTest.ids(m.path("shownCards"));
                assertTrue(shown.isEmpty() || shown.equals(offered), "other library cards shown: " + m);
            }
            JsonNode last =
                    alex.ofType("selection").get(alex.ofType("selection").size() - 1);
            assertTrue(last.path("shownCards").isEmpty(), "still shown after the choice: " + last);
        } finally {
            alex.close();
            sam.close();
            server.stop();
        }
    }

    /**
     * Phase 026: a scry asks only about the cards the player looks at; no id of another library card, and nothing
     * about the question reaches the opponent, before and after the answer.
     */
    @Test
    void aScryShowsOnlyTheLookedAtCardsAndOnlyToItsPlayer() throws Exception {
        Duration wait = Duration.ofSeconds(60);
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient alex = TestClient.connect(port);
        TestClient sam = TestClient.connect(port);
        try {
            alex.msg("type", "createRoom", "playerName", "Alex", "opponent", "human", "aiDeck", null, "aiLevel", null);
            JsonNode joined = alex.await("joined", m -> true, wait);
            sam.msg("type", "joinRoom", "code", joined.path("roomCode").asText(), "playerName", "Sam");
            sam.await("joined", m -> true, wait);
            for (TestClient c : List.of(alex, sam)) {
                String deck = c == alex ? "30 Island\n30 Preordain\n" : "60 Mountain\n";
                c.msg("type", "setDeck", "deck", deck);
                c.await("deckResult", m -> m.path("ok").asBoolean(), wait);
                c.autoPlay = true;
            }
            alex.playCards = true;
            alex.holdAtRequest = "arrange";
            alex.msg("type", "setReady", "ready", true);
            sam.msg("type", "setReady", "ready", true);

            JsonNode question = ScryTest.question(alex);
            List<Integer> library = new ArrayList<>();
            for (Card c : ForgeAccess.human(server, joined.path("token").asText())
                    .getPlayer()
                    .getCardsIn(ZoneType.Library)) {
                library.add(c.getId());
            }
            List<Integer> looked =
                    LibraryChoiceTest.ids(question.path("request").path("cards"));
            assertEquals(library.subList(0, 2), looked, "the top two cards: " + question);
            Thread.sleep(300); // time for a message that must not come
            assertNothingAbout(library, sam);
            // Alex: the two cards are in the question and nowhere else, the rest of the library nowhere at all.
            synchronized (alex.received) {
                for (JsonNode m : alex.received) {
                    assertNoCardId(m, m == question ? library.subList(2, library.size()) : library, m);
                }
            }

            ScryTest.answer(alex, "[1]", "[0]");
            ScryTest.awaitInHand(alex, looked.get(1));
            Thread.sleep(300);
            assertNothingAbout(library, sam);
            assertEquals(
                    List.of(),
                    sam.ofType("request").stream()
                            .filter(m -> "arrange"
                                    .equals(m.path("request").path("kind").asText()))
                            .toList());
            for (TestClient c : List.of(alex, sam)) {
                for (JsonNode m : c.ofType("state")) {
                    assertFilteredFor(m.path("state"));
                }
            }
        } finally {
            alex.close();
            sam.close();
            server.stop();
        }
    }

    private static boolean isAfter(TestClient client, JsonNode message, JsonNode earlier) {
        for (JsonNode m : client.received) { // await holds the lock
            if (m == earlier || m == message) {
                return m == earlier;
            }
        }
        return false;
    }

    /** No card with one of these ids, no reference to one and no shown cards at all in what the client received. */
    private static void assertNothingAbout(List<Integer> cardIds, TestClient client) {
        synchronized (client.received) {
            for (JsonNode m : client.received) {
                assertTrue(m.path("shownCards").isEmpty(), "shown to the opponent: " + m);
                assertNoCardId(m, cardIds, m);
            }
        }
    }

    private static void assertNoCardId(JsonNode node, List<Integer> cardIds, JsonNode message) {
        boolean isCard = node.has("zone") || "card".equals(node.path("kind").asText());
        assertFalse(isCard && cardIds.contains(node.path("id").asInt()), "card of the choice leaked: " + message);
        for (String field : new String[] {"cardId", "sourceCardId", "sourceId", "attackerId", "attachedToId"}) {
            assertFalse(
                    node.has(field)
                            && node.path(field).isInt()
                            && cardIds.contains(node.path(field).asInt()),
                    "id of the choice leaked: " + message);
        }
        for (String field : new String[] {"cardIds", "actionableIds", "autoTapIds", "blockerIds"}) {
            for (JsonNode id : node.path(field)) {
                assertFalse(cardIds.contains(id.asInt()), "id of the choice leaked: " + message);
            }
        }
        node.elements().forEachRemaining(n -> assertNoCardId(n, cardIds, message));
    }

    private static boolean showsCardOf(JsonNode state, int playerId) {
        for (JsonNode item : state.path("stack")) {
            if (item.path("controllerId").asInt() == playerId) {
                return true;
            }
        }
        for (JsonNode player : state.path("players")) {
            for (String zone : new String[] {"hand", "battlefield", "graveyard", "exile", "command"}) {
                for (JsonNode card : player.path(zone)) {
                    if (card.path("ownerId").asInt() == playerId
                            && !card.path("hidden").asBoolean()) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private static void collectImageKeys(JsonNode node, List<String> out) {
        if (node.isObject()) {
            JsonNode key = node.path("imageKey");
            if (key.isTextual()) {
                out.add(key.asText());
            }
            node.elements().forEachRemaining(n -> collectImageKeys(n, out));
        } else if (node.isArray()) {
            node.forEach(n -> collectImageKeys(n, out));
        }
    }

    /** Checks one state message from the point of view of its receiver (youId). Also used by RoomGameTest. */
    static void assertFilteredFor(JsonNode state) {
        int you = state.path("youId").asInt();
        assertFalse(state.path("youId").isNull(), "youId missing");

        for (JsonNode player : state.path("players")) {
            JsonNode hand = player.path("hand");
            if (player.path("id").asInt() == you) {
                assertEquals(player.path("handSize").asInt(), hand.size(), "own hand must be complete");
                for (JsonNode card : hand) {
                    assertFalse(card.path("hidden").asBoolean(), "own hand card hidden: " + card);
                }
            } else {
                // These decks have no effects that reveal a hand, so nothing may be sent.
                assertEquals(0, hand.size(), "opponent hand leaked: " + hand);
            }
            assertFalse(player.has("library"), "library contents must never be sent");
        }
        assertNoLibraryCards(state);
        assertHiddenCardsHaveNoDetails(state);
    }

    private static void assertNoLibraryCards(JsonNode node) {
        if (node.isObject()) {
            if (node.has("zone") && node.has("hidden")) {
                assertFalse("library".equals(node.path("zone").asText()), "library card sent: " + node);
            }
            node.elements().forEachRemaining(HiddenInfoTest::assertNoLibraryCards);
        } else if (node.isArray()) {
            node.forEach(HiddenInfoTest::assertNoLibraryCards);
        }
    }

    private static void assertHiddenCardsHaveNoDetails(JsonNode node) {
        if (node.isObject()) {
            if (node.path("faceDown").asBoolean(false)) {
                assertTrue(node.path("imageKey").isNull(), "face-down card exposes its image: " + node);
            }
            if (node.path("hidden").asBoolean(false)) {
                for (String field : DETAIL_FIELDS) {
                    assertTrue(node.path(field).isNull(), "hidden card exposes " + field + ": " + node);
                }
                assertTrue(node.path("counters").isEmpty(), "hidden card exposes counters: " + node);
                assertTrue(node.path("keywords").isEmpty(), "hidden card exposes keywords: " + node);
            }
            Iterator<JsonNode> it = node.elements();
            it.forEachRemaining(HiddenInfoTest::assertHiddenCardsHaveNoDetails);
        } else if (node.isArray()) {
            node.forEach(HiddenInfoTest::assertHiddenCardsHaveNoDetails);
        }
    }
}
