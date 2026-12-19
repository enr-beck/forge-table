package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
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
            }
            Iterator<JsonNode> it = node.elements();
            it.forEachRemaining(HiddenInfoTest::assertHiddenCardsHaveNoDetails);
        } else if (node.isArray()) {
            node.forEach(HiddenInfoTest::assertHiddenCardsHaveNoDetails);
        }
    }
}
