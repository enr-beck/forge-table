package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.Game;
import forge.game.GameLogEntryType;
import forge.game.card.Card;
import forge.game.event.GameEventAddLog;
import forge.game.player.Player;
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
        "name",
        "manaCost",
        "typeLine",
        "text",
        "power",
        "toughness",
        "loyalty",
        "setCode",
        "imageKey",
        "attachedToId",
        "currentText",
        "rarity",
        "frameColors",
        "layout",
        "otherFace"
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

    /**
     * Phase 050: four players, two bots and two AI (scenario hidden-info-four). Each bot sees for each of the other
     * three only the hand size, the library size and that a face-down card is there; no card name of another player's
     * hand, library or face-down card reaches it in any message, over several turns of every player.
     */
    @Test
    void withFourPlayersNoBotSeesAHiddenCardOfTheOtherThree() throws Exception {
        List<List<String>> secrets = List.of(
                List.of("Lightning Bolt", "Colossal Dreadmaw", "Grizzly Bears"),
                List.of("Giant Growth", "Craw Wurm", "Hill Giant"),
                List.of("Doom Blade", "Serra Angel", "Gray Ogre"),
                List.of("Counterspell", "Shivan Dragon", "Ornithopter"));
        Duration wait = Duration.ofSeconds(60);
        GatewayServer server =
                GameHarness.startServer(GameHarness.settings(120).withStartState(Scenario.file("hidden-info-four")));
        int port = server.start("127.0.0.1", 0);
        TestClient alex = TestClient.connect(port);
        TestClient sam = TestClient.connect(port);
        try {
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
                    "commander",
                    "seats",
                    4);
            String code = alex.await("joined", m -> true, wait).path("roomCode").asText();
            sam.msg("type", "joinRoom", "code", code, "playerName", "Sam");
            sam.await("joined", m -> true, wait);
            alex.msg("type", "fillWithAi");
            // Any legal deck: the state file replaces every zone.
            String deck = "99 Mountain\nCommander\n1 Krenko, Mob Boss";
            for (TestClient bot : List.of(alex, sam)) {
                bot.msg("type", "setDeck", "deck", deck);
                bot.await("deckResult", m -> m.path("ok").asBoolean(), wait);
                bot.autoPlay = true;
            }
            alex.msg("type", "setReady", "ready", true);
            sam.msg("type", "setReady", "ready", true);

            // Turn 3 is p2's; by turn 7 every player has had a turn and drawn from the library.
            sam.await("state", m -> m.path("state").path("turn").asInt() >= 7, GameHarness.timeout());
            alex.await("state", m -> m.path("state").path("turn").asInt() >= 7, wait);

            List<TestClient> bots = List.of(alex, sam);
            for (int seat = 0; seat < 2; seat++) {
                TestClient bot = bots.get(seat);
                List<JsonNode> states = bot.ofType("state");
                JsonNode last = states.get(states.size() - 1).path("state");
                assertEquals(4, last.path("players").size(), last.toString());
                for (JsonNode message : states) {
                    assertFilteredFor(message.path("state"));
                }
                for (JsonNode p : last.path("players")) {
                    int id = p.path("id").asInt();
                    if (id == last.path("youId").asInt()) {
                        continue;
                    }
                    assertTrue(p.path("handSize").asInt() >= 1, p.toString());
                    assertTrue(p.path("librarySize").asInt() >= 1, p.toString());
                    // The bots' face-down creatures show as nameless 2/2s, the AI's exiled ones as hidden cards.
                    JsonNode faceDown = p.path(id < 2 ? "battlefield" : "exile").path(0);
                    assertTrue(faceDown.path("faceDown").asBoolean(), "another player's face-down card: " + p);
                    assertTrue(
                            faceDown.path("hidden").asBoolean()
                                    || faceDown.path("name").asText().isEmpty(),
                            "another player's face-down card: " + p);
                }
                synchronized (bot.received) {
                    for (JsonNode message : bot.received) {
                        String text = message.toString();
                        for (int other = 0; other < 4; other++) {
                            if (other == seat) {
                                continue;
                            }
                            for (String name : secrets.get(other)) {
                                assertFalse(
                                        text.contains(name),
                                        "seat " + seat + " learned " + name + " of seat " + other + ": " + text);
                            }
                        }
                    }
                }
            }
            alex.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            sam.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
        } finally {
            alex.close();
            sam.close();
            server.stop();
        }
    }

    /**
     * Phase 036: Forge's game log reaches the player, filtered with Forge's visibility, and comes back whole after a
     * reconnect. Board (scenario game-log): Lightning Bolt against a face-down Grizzly Bears; the AI holds Llanowar
     * Elves.
     */
    @Test
    void theLogShowsWhatHappenedAndNothingHidden() throws Exception {
        try (Scenario s = Scenario.start("game-log")) {
            Game game = s.game();
            Player ai = game.getPlayers().stream()
                    .filter(p -> p.getController().isAI())
                    .findFirst()
                    .orElseThrow();
            Card elves = ai.getCardsIn(ZoneType.Hand).get(0);
            Card mountain = s.game().getPlayers().stream()
                    .filter(p -> !p.getController().isAI())
                    .findFirst()
                    .orElseThrow()
                    .getCardsIn(ZoneType.Battlefield)
                    .get(0);
            // Lines with a card the bot may not see: one names it (left out), one does not (kept, without the card).
            game.fireEvent(
                    new GameEventAddLog(GameLogEntryType.STACK_RESOLVE, "Test: AI holds " + elves.getName(), elves));
            game.fireEvent(new GameEventAddLog(GameLogEntryType.STACK_RESOLVE, "Test: AI shuffles a card", elves));
            // Forge's lines about a cast that was broken off name a hand card without passing the card along.
            for (String brokenOff : List.of(
                    elves + " - [AI did not cast, no legal targets] - Test",
                    elves + " - [Couldn't add to stack, failed to target] - Test",
                    elves + " - returned to Hand (could not be put on the stack)",
                    "AI cast of card #" + elves.getId() + " was taken back")) {
                game.fireEvent(new GameEventAddLog(GameLogEntryType.STACK_ADD, brokenOff));
            }
            // A line with a card the bot sees: kept with the card.
            game.fireEvent(new GameEventAddLog(GameLogEntryType.STACK_RESOLVE, "Test: about a Mountain", mountain));
            // A phase step is not part of Forge's default detail level.
            game.fireEvent(new GameEventAddLog(GameLogEntryType.PHASE, "Test: a phase step"));

            int faceDown = s.opponent().path("battlefield").get(0).path("id").asInt();
            int bolt = s.card("Lightning Bolt");
            s.click(bolt);
            s.await("selection", m -> Scenario.offers(m, faceDown));
            s.click(faceDown);
            JsonNode pay = s.await("buttons", m -> m.path("okEnabled").asBoolean());
            if (pay.path("autoPay").asBoolean() || pay.path("okLabel").asText().contains("Auto")) {
                s.ok();
            }
            s.await("gameLog", m -> anyText(m, "cast Lightning Bolt"));
            // Until the creature dies (and is turned face up) nothing may name it.
            for (JsonNode entry : entries(s.bot.ofType("gameLog"))) {
                assertFalse(entry.path("text").asText().contains("Grizzly Bears"), "face-down card named: " + entry);
            }
            s.passUntilStackEmpty();
            s.settle();

            List<JsonNode> messages = s.bot.ofType("gameLog");
            assertTrue(messages.get(0).path("reset").asBoolean(), "the first gameLog starts the log: " + messages);
            List<JsonNode> log = entries(messages);
            JsonNode cast = find(log, "cast Lightning Bolt");
            assertEquals("stackAdd", cast.path("kind").asText());
            assertEquals(bolt, cast.path("cardId").asInt(), cast.toString());
            assertNotNull(find(log, "Test: AI shuffles a card"));
            assertTrue(find(log, "Test: AI shuffles a card").path("cardId").isNull(), "hidden card linked");
            assertEquals(
                    mountain.getId(),
                    find(log, "Test: about a Mountain").path("cardId").asInt());
            for (JsonNode entry : log) {
                String text = entry.path("text").asText();
                assertFalse(text.contains("Llanowar Elves"), "hidden hand card named: " + entry);
                assertFalse(text.contains("card #" + elves.getId()), "id of a hidden hand card: " + entry);
                assertFalse(text.contains("a phase step"), "phase steps are not shown: " + entry);
            }

            s.reconnect();
            JsonNode again = s.await("gameLog", m -> m.path("reset").asBoolean());
            assertEquals(texts(log), texts(entries(List.of(again))), "a reconnect gets the same log");
        }
    }

    /** The entries of these gameLog messages in order, starting at the last reset. */
    private static List<JsonNode> entries(List<JsonNode> messages) {
        List<JsonNode> out = new ArrayList<>();
        for (JsonNode m : messages) {
            if (m.path("reset").asBoolean()) {
                out.clear();
            }
            m.path("entries").forEach(out::add);
        }
        return out;
    }

    private static List<String> texts(List<JsonNode> entries) {
        return entries.stream().map(e -> e.path("text").asText()).toList();
    }

    private static boolean anyText(JsonNode message, String part) {
        for (JsonNode e : message.path("entries")) {
            if (e.path("text").asText().contains(part)) {
                return true;
            }
        }
        return false;
    }

    private static JsonNode find(List<JsonNode> log, String part) {
        for (JsonNode e : log) {
            if (e.path("text").asText().contains(part)) {
                return e;
            }
        }
        throw new AssertionError("no log entry with '" + part + "' in " + log);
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
    /**
     * Phase 054: a face-down card shows its real face (otherFace) only to its controller; the opponent's face-down
     * card comes with no trace of it, also not by name anywhere in the state.
     */
    @Test
    void aFaceDownCardShowsItsFaceOnlyToItsController() throws Exception {
        try (Scenario s = Scenario.start("game-state")) {
            JsonNode own = firstFaceDown(s.me());
            assertEquals("Grizzly Bears", own.path("otherFace").path("name").asText(), own.toString());
            JsonNode theirs = firstFaceDown(s.opponent());
            assertTrue(theirs.path("otherFace").isNull(), theirs.toString());
            assertTrue(theirs.path("imageKey").isNull(), theirs.toString());
            assertFalse(
                    s.state().toString().contains("Llanowar Elves"), s.state().toString());
            assertFilteredFor(s.state());
        }
    }

    /**
     * Phase 056: the current text of the opponent's face-down card says nothing about the card below, also not its
     * morph cost (scenario current-text: a face-down Exalted Angel on each side).
     */
    @Test
    void aFaceDownCardsCurrentTextHidesTheCardBelow() throws Exception {
        try (Scenario s = Scenario.start("current-text")) {
            JsonNode theirs = firstFaceDown(s.opponent());
            assertTrue(theirs.path("currentText").isNull(), theirs.toString());
            assertFalse(
                    s.opponent().toString().contains("Exalted"), s.opponent().toString());
            assertFalse(s.opponent().toString().contains("Morph"), s.opponent().toString());
            assertFilteredFor(s.state());
        }
    }

    private static JsonNode firstFaceDown(JsonNode player) {
        for (JsonNode c : player.path("battlefield")) {
            if (c.path("faceDown").asBoolean()) {
                return c;
            }
        }
        throw new AssertionError("no face-down card: " + player.path("battlefield"));
    }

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
    /**
     * Spectators (phase 051) see only what every player may see: no hand cards of either player, no library, no
     * question, prompt or button of a player; but the battlefield, the log and the end of the game. One spectator
     * watches from the lobby, a second one comes in during the game and gets the state at once.
     */
    @Test
    void spectatorsSeeOnlyWhatEveryPlayerMaySee() throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        int port = server.start("127.0.0.1", 0);
        TestClient bot = TestClient.connect(port);
        TestClient kim = TestClient.connect(port);
        TestClient late = TestClient.connect(port);
        // A spectator sends nothing by itself; the browser pings, so do we, or the heartbeat closes the connection.
        java.util.concurrent.ScheduledExecutorService pings =
                java.util.concurrent.Executors.newSingleThreadScheduledExecutor();
        pings.scheduleAtFixedRate(() -> kim.send("{\"type\":\"ping\"}"), 10, 10, java.util.concurrent.TimeUnit.SECONDS);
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
            String code = bot.await("joined", m -> true, Duration.ofSeconds(10))
                    .path("roomCode")
                    .asText();
            kim.msg("type", "watchRoom", "code", code.toLowerCase(), "playerName", "Kim");
            assertEquals(
                    "Kim",
                    kim.await("watching", m -> true, Duration.ofSeconds(10))
                            .path("name")
                            .asText());
            bot.await("room", m -> m.path("spectators").toString().contains("Kim"), Duration.ofSeconds(10));

            bot.msg("type", "setDeck", "deck", GameHarness.deck("backup/red-aggro.txt"));
            bot.await("deckResult", m -> m.path("ok").asBoolean(), Duration.ofSeconds(10));
            // A passive bot (it answers in its own message handler; an active one needs its own await loop).
            bot.autoPlay = true;
            bot.msg("type", "setReady", "ready", true);

            // Once the AI has a permanent on the battlefield, a latecomer gets that board at once.
            kim.await("state", HiddenInfoTest::anyNamedPermanent, GameHarness.timeout());
            late.msg("type", "watchRoom", "code", code, "playerName", "Kim");
            assertEquals(
                    "Kim 2",
                    late.await("watching", m -> true, Duration.ofSeconds(10))
                            .path("name")
                            .asText());
            late.await("state", HiddenInfoTest::anyNamedPermanent, Duration.ofSeconds(10));
            late.await("gameLog", m -> m.path("reset").asBoolean(), Duration.ofSeconds(10));
            late.msg("type", "leaveRoom");
            bot.await("room", m -> !m.path("spectators").toString().contains("Kim 2"), Duration.ofSeconds(10));

            JsonNode botOver = bot.await("gameOver", m -> true, GameHarness.timeout());
            JsonNode kimOver = kim.await("gameOver", m -> true, Duration.ofSeconds(10));
            assertEquals(botOver.path("winner").asText(), kimOver.path("winner").asText());

            assertFalse(kim.ofType("gameLog").isEmpty(), "spectators get the game log");
            for (String type : List.of("prompt", "buttons", "selection", "request", "tip", "error")) {
                assertEquals(List.of(), kim.ofType(type), "a spectator got " + type);
            }
            for (JsonNode message : kim.ofType("state")) {
                JsonNode state = message.path("state");
                assertTrue(state.path("youId").isNull(), "a spectator has no player: " + state);
                for (JsonNode player : state.path("players")) {
                    assertEquals(0, player.path("hand").size(), "hand shown to a spectator: " + player);
                    assertFalse(player.has("library"), "library contents must never be sent");
                }
                assertNoLibraryCards(state);
                assertHiddenCardsHaveNoDetails(state);
            }
        } finally {
            pings.shutdownNow();
            for (TestClient c : List.of(bot, kim, late)) {
                try {
                    c.close();
                } catch (RuntimeException e) {
                    // already closed by the server
                }
            }
            server.stop();
        }
    }

    /** A state with a permanent whose name the spectator may see. */
    private static boolean anyNamedPermanent(JsonNode stateMessage) {
        for (JsonNode player : stateMessage.path("state").path("players")) {
            for (JsonNode card : player.path("battlefield")) {
                if (!card.path("name").isNull() && !"".equals(card.path("name").asText())) {
                    return true;
                }
            }
        }
        return false;
    }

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
            assertNull(MessageChecks.wrongCardId(node), node.toString());
            if (node.path("faceDown").asBoolean(false)) {
                assertTrue(node.path("imageKey").isNull(), "face-down card exposes its image: " + node);
                assertTrue(node.path("setCode").isNull(), "face-down card exposes its set: " + node);
                assertTrue(node.path("rarity").isNull(), "face-down card exposes its rarity: " + node);
                // Forge's face-down state has no colours, so its frame must not hint at the card below either.
                String frame = node.path("frameColors").asText("C");
                assertTrue("C".equals(frame), "face-down card exposes its colours: " + node);
                assertTrue(node.path("parts").isEmpty(), "face-down card exposes its halves: " + node);
            }
            if (node.path("hidden").asBoolean(false)) {
                for (String field : DETAIL_FIELDS) {
                    assertTrue(node.path(field).isNull(), "hidden card exposes " + field + ": " + node);
                }
                assertTrue(node.path("counters").isEmpty(), "hidden card exposes counters: " + node);
                assertTrue(node.path("parts").isEmpty(), "hidden card exposes its halves: " + node);
                assertTrue(node.path("exiledCardIds").isEmpty(), "hidden card exposes what it exiled: " + node);
                assertTrue(node.path("keywords").isEmpty(), "hidden card exposes keywords: " + node);
            }
            Iterator<JsonNode> it = node.elements();
            it.forEachRemaining(HiddenInfoTest::assertHiddenCardsHaveNoDetails);
        } else if (node.isArray()) {
            node.forEach(HiddenInfoTest::assertHiddenCardsHaveNoDetails);
        }
    }
}
