package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import forge.game.Game;
import forge.game.GameLogEntryType;
import forge.game.card.Card;
import forge.game.event.GameEventAddLog;
import forge.game.player.Player;
import forge.game.zone.ZoneType;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 036: Forge's game log reaches the player, filtered with Forge's visibility, and comes back whole after a
 * reconnect. Board: Lightning Bolt against a face-down Grizzly Bears; the AI holds Llanowar Elves.
 */
@ExtendWith(TestSeed.class)
class GameLogTest {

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
}
