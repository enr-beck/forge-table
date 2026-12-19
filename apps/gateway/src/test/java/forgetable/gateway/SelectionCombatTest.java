package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phase 007: selection, combat and stack targets in the recorded vs-AI games. In the passive game
 * the bot only has priority and the AI attacks it; in the active game the bot plays cards, pays
 * mana with Auto and attacks.
 */
@ExtendWith(TestSeed.class)
class SelectionCombatTest {

    @Test
    void selectionMessagesArrive() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();
        dump(t, "vs-ai-transcript.jsonl");
        List<JsonNode> selections = t.ofType("selection");
        assertFalse(selections.isEmpty(), "no selection received");
        assertTrue(
                selections.stream().anyMatch(s -> s.path("actionableIds").size() > 0),
                "Forge never reported a playable card (are the highlight preferences on?)");
    }

    @Test
    void aiAttacksShowUpAsCombat() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAi();
        List<JsonNode> combats = t.ofType("state").stream()
                .map(s -> s.path("state").path("combat"))
                .filter(c -> !c.isNull())
                .toList();
        assertFalse(combats.isEmpty(), "the AI never attacked a passive bot");
        for (JsonNode combat : combats) {
            assertTrue(combat.path("attackers").size() > 0, "combat without attackers: " + combat);
            for (JsonNode a : combat.path("attackers")) {
                assertTrue(a.path("blockerIds").isArray(), "blockerIds missing: " + a);
            }
        }
        assertTrue(
                combats.stream()
                        .flatMap(c -> stream(c.path("attackers")))
                        .anyMatch(a ->
                                "player".equals(a.path("defender").path("kind").asText())),
                "no attacker with a player as defender");
    }

    @Test
    void activeBotPaysManaWithAutoTapPreview() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAiActive();
        dump(t, "vs-ai-active-transcript.jsonl");
        assertTrue(t.finished(), "active game did not end in time; last: " + tail(t.received()));
        assertTrue(
                t.ofType("selection").stream()
                        .anyMatch(s -> s.path("autoTapIds").size() > 0),
                "no selection with an auto-tap preview (mana payment)");
    }

    @Test
    void activeBotAttacks() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAiActive();
        boolean ownAttack = t.ofType("state").stream().map(m -> m.path("state")).anyMatch(state -> {
            int you = state.path("youId").asInt();
            return state.path("activePlayerId").asInt() == you
                    && stream(state.path("combat").path("attackers"))
                            .anyMatch(a -> "player"
                                            .equals(a.path("defender")
                                                    .path("kind")
                                                    .asText())
                                    && a.path("defender").path("id").asInt() != you);
        });
        assertTrue(ownAttack, "the bot's attack never showed up as combat");
        // Forge's InputAttack: possible attackers as actionable, the defender being attacked as chosen.
        assertTrue(
                t.ofType("selection").stream()
                        .anyMatch(s -> s.path("actionableIds").size() > 0
                                && stream(s.path("chosen"))
                                        .anyMatch(c ->
                                                "player".equals(c.path("kind").asText()))),
                "no declare-attackers selection (actionable attackers, defender chosen)");
    }

    @Test
    void unknownStackItemIsRefused() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAiActive();
        assertTrue(
                t.ofType("error").stream()
                        .anyMatch(
                                e -> "unknown_stack_item".equals(e.path("code").asText())),
                "selectStackItem with an unknown id was not refused");
    }

    /**
     * Hidden information: every id in a selection must be part of the receiver's state just before
     * or just after it; every id in combat and stack targets must be part of the same state.
     */
    @Test
    void newFieldsReferOnlyToKnownIds() throws Exception {
        assertRefsKnown(GameHarness.playVsAi());
        GameHarness.Transcript active = GameHarness.playVsAiActive();
        assertRefsKnown(active);
        for (JsonNode m : active.ofType("state")) {
            HiddenInfoTest.assertFilteredFor(m.path("state"));
        }
    }

    /** Forge fills Loyalty with "0" for every permanent; the gateway sends it only for planeswalkers. */
    @Test
    void loyaltyOnlyForPlaneswalkers() throws Exception {
        GameHarness.Transcript t = GameHarness.playVsAiActive();
        for (JsonNode m : t.ofType("state")) {
            assertLoyaltyOnlyForPlaneswalkers(m.path("state"));
        }
    }

    private static void assertLoyaltyOnlyForPlaneswalkers(JsonNode node) {
        if (node.isObject()) {
            if (node.has("zone") && node.has("loyalty") && !node.path("loyalty").isNull()) {
                assertTrue(
                        node.path("type").asText().contains("Planeswalker"), "loyalty on a non-planeswalker: " + node);
            }
            node.elements().forEachRemaining(SelectionCombatTest::assertLoyaltyOnlyForPlaneswalkers);
        } else if (node.isArray()) {
            node.elements().forEachRemaining(SelectionCombatTest::assertLoyaltyOnlyForPlaneswalkers);
        }
    }

    // ------------------------------------------------------------------ helpers

    private static void assertRefsKnown(GameHarness.Transcript t) {
        List<JsonNode> received = t.received();
        JsonNode lastState = null;
        List<JsonNode> waiting = new ArrayList<>(); // selections seen since lastState
        for (JsonNode m : received) {
            String type = m.path("type").asText();
            if ("state".equals(type)) {
                JsonNode state = m.path("state");
                assertStateRefsKnown(state);
                for (JsonNode s : waiting) {
                    assertSelectionKnown(s, lastState, state);
                }
                waiting.clear();
                lastState = state;
            } else if ("selection".equals(type)) {
                waiting.add(m);
            }
        }
        for (JsonNode s : waiting) {
            assertSelectionKnown(s, lastState, null);
        }
    }

    private static void assertStateRefsKnown(JsonNode state) {
        Known known = Known.of(state);
        for (JsonNode item : state.path("stack")) {
            for (JsonNode ref : item.path("targets")) {
                assertTrue(known.has(ref), "stack target not in state: " + ref);
            }
        }
        JsonNode combat = state.path("combat");
        for (JsonNode a : combat.path("attackers")) {
            assertTrue(known.cards.contains(a.path("attackerId").asInt()), "attacker not in state: " + a);
            if (!a.path("defender").isNull()) {
                assertTrue(known.has(a.path("defender")), "defender not in state: " + a);
            }
            for (JsonNode b : a.path("blockerIds")) {
                assertTrue(known.cards.contains(b.asInt()), "blocker not in state: " + a);
            }
        }
    }

    private static void assertSelectionKnown(JsonNode selection, JsonNode before, JsonNode after) {
        Known known = Known.of(before).plus(Known.of(after));
        // Cards chosen from the library are not in the state; the selection brings them along.
        selection.path("shownCards").forEach(c -> known.cards.add(c.path("id").asInt()));
        for (String field : List.of("cardIds", "actionableIds", "autoTapIds")) {
            for (JsonNode id : selection.path(field)) {
                assertTrue(known.cards.contains(id.asInt()), field + " id " + id + " not in state: " + selection);
            }
        }
        for (String field : List.of("targets", "chosen")) {
            for (JsonNode ref : selection.path(field)) {
                assertTrue(known.has(ref), field + " " + ref + " not in state: " + selection);
            }
        }
        for (JsonNode id : selection.path("autoTapIds")) {
            assertTrue(
                    stream(selection.path("actionableIds")).anyMatch(a -> a.asInt() == id.asInt()),
                    "autoTapIds must be part of actionableIds: " + selection);
        }
    }

    /** Ids of cards, players and stack items in one state message. */
    private record Known(List<Integer> cards, List<Integer> players, List<Integer> stack) {

        static Known of(JsonNode state) {
            List<Integer> cards = new ArrayList<>();
            List<Integer> players = new ArrayList<>();
            List<Integer> stack = new ArrayList<>();
            if (state != null) {
                for (JsonNode p : state.path("players")) {
                    players.add(p.path("id").asInt());
                    for (String zone : List.of("hand", "battlefield", "graveyard", "exile", "command")) {
                        p.path(zone).forEach(c -> cards.add(c.path("id").asInt()));
                    }
                }
                for (JsonNode item : state.path("stack")) {
                    stack.add(item.path("id").asInt());
                    if (!item.path("sourceCardId").isNull()) {
                        cards.add(item.path("sourceCardId").asInt());
                    }
                }
            }
            return new Known(cards, players, stack);
        }

        Known plus(Known other) {
            List<Integer> c = new ArrayList<>(cards);
            c.addAll(other.cards);
            List<Integer> p = new ArrayList<>(players);
            p.addAll(other.players);
            List<Integer> s = new ArrayList<>(stack);
            s.addAll(other.stack);
            return new Known(c, p, s);
        }

        boolean has(JsonNode ref) {
            int id = ref.path("id").asInt();
            return switch (ref.path("kind").asText()) {
                case "card" -> cards.contains(id);
                case "player" -> players.contains(id);
                case "stack" -> stack.contains(id);
                default -> false;
            };
        }
    }

    private static String tail(List<JsonNode> received) {
        return received.subList(Math.max(0, received.size() - 5), received.size())
                .toString();
    }

    private static java.util.stream.Stream<JsonNode> stream(JsonNode array) {
        List<JsonNode> out = new ArrayList<>();
        array.forEach(out::add);
        return out.stream();
    }

    /** Writes the recording to target/ (one message per line) for looking at it after a run. */
    private static void dump(GameHarness.Transcript t, String name) throws Exception {
        Path file = Path.of("target", name);
        Files.writeString(file, t.received().stream().map(JsonNode::toString).collect(Collectors.joining("\n")));
        assertEquals(true, Files.exists(file));
    }
}
