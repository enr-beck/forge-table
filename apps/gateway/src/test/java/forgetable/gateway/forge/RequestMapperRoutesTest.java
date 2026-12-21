package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

import forge.game.player.PlayerView;
import forge.gamemodes.net.ProtocolMethod;
import forge.trackable.Tracker;
import forgetable.gateway.protocol.ReplyValue;
import forgetable.gateway.protocol.RequestPayload;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * RequestMapper routes that no game test reaches, because Forge calls them only in situations our games do not
 * produce (the Forge desktop/mobile dialogs, a preference we leave off, effects that choose among non-card entities).
 * Each test checks the request the browser gets, the conversion of a valid reply, the refusal of an invalid one and
 * the fallback answer. Scenario tests cover the routes a real game reaches (e.g. showInputDialog for "X = Other...").
 */
class RequestMapperRoutesTest {

    private final RequestMapper mapper = new RequestMapper(new ViewProjector(null, null, ""));
    private final Tracker tracker = new Tracker();

    @Test
    void confirmWithForgesLabels() {
        // (CardView card, String question, boolean defaultYes, List<String> options)
        RequestMapper.Prepared p = mapper.prepare(
                ProtocolMethod.confirm, new Object[] {null, "Use the ability?", false, List.of("Play", "Draw")});
        RequestPayload.Confirm request = assertInstanceOf(RequestPayload.Confirm.class, p.payload());
        assertEquals("Use the ability?", request.text());
        assertEquals("Play", request.yesLabel());
        assertEquals("Draw", request.noLabel());
        assertEquals(List.of(), request.cardIds());
        assertEquals(true, p.convert().apply(new ReplyValue.Confirm(true)));
        assertEquals(false, p.fallback(), "no answer in time: Forge's default");
        assertRefused(p, new ReplyValue.Indices(List.of(0)));
    }

    @Test
    void confirmDialogKeepsTitleAndButtons() {
        // (String message, String title, String yes, String no, boolean defaultYes) – e.g. "mana floating"
        RequestMapper.Prepared p = mapper.prepare(
                ProtocolMethod.showConfirmDialog,
                new Object[] {"Mana will be lost", "Mana floating", "OK", "Cancel", true});
        RequestPayload.Confirm request = assertInstanceOf(RequestPayload.Confirm.class, p.payload());
        assertEquals("Mana floating", request.title());
        assertEquals("Mana will be lost", request.text());
        assertEquals("OK", request.yesLabel());
        assertEquals("Cancel", request.noLabel());
        assertEquals(false, p.convert().apply(new ReplyValue.Confirm(false)));
        assertEquals(true, p.fallback());
    }

    @Test
    void optionDialogAnswersWithTheIndex() {
        // (String message, String title, FSkinProp icon, List<String> options, int defaultOption)
        RequestMapper.Prepared p = mapper.prepare(
                ProtocolMethod.showOptionDialog, new Object[] {"Pick one", "Title", null, List.of("A", "B", "C"), 2});
        RequestPayload.Choose request = assertInstanceOf(RequestPayload.Choose.class, p.payload());
        assertEquals(1, request.min());
        assertEquals(1, request.max());
        assertEquals(
                List.of("A", "B", "C"),
                request.options().stream().map(o -> o.label()).toList());
        assertEquals(1, p.convert().apply(new ReplyValue.Indices(List.of(1))));
        assertEquals(2, p.fallback());
        assertRefused(p, new ReplyValue.Indices(List.of(3)));
        assertRefused(p, new ReplyValue.Indices(List.of()));
        assertRefused(p, new ReplyValue.Indices(List.of(0, 1)));
    }

    @Test
    void inputDialogWithoutSuggestions() {
        // (String message, String title, FSkinProp icon, String initial, List<String> options, boolean numeric)
        RequestMapper.Prepared p =
                mapper.prepare(ProtocolMethod.showInputDialog, new Object[] {"Name?", "Title", null, "x", null, false});
        RequestPayload.Input request = assertInstanceOf(RequestPayload.Input.class, p.payload());
        assertEquals(List.of(), request.suggestions());
        assertEquals("x", request.initial());
        assertEquals("abc", p.convert().apply(new ReplyValue.Text("abc")));
        assertNull(p.fallback(), "no answer: null = cancelled, Forge's own meaning");
        assertRefused(p, new ReplyValue.Confirm(true));
    }

    @Test
    void singleEntityOptionalMayBeNone() {
        List<Object> players = players(2);
        // (String title, List<GameEntityView> options, DelayedReveal reveal, boolean optional)
        RequestMapper.Prepared p = mapper.prepare(
                ProtocolMethod.chooseSingleEntityForEffect, new Object[] {"Choose a player", players, null, true});
        RequestPayload.Choose request = assertInstanceOf(RequestPayload.Choose.class, p.payload());
        assertEquals(0, request.min());
        assertEquals(1, request.max());
        assertEquals("player", request.options().get(1).ref().kind());
        assertEquals(11, request.options().get(1).ref().id());
        assertSame(players.get(1), p.convert().apply(new ReplyValue.Indices(List.of(1))));
        assertNull(p.convert().apply(new ReplyValue.Indices(List.of())));
        assertNull(p.fallback());
    }

    /** Forge reads the answer without a null check (AbstractGuiGame.one and oneOrNone), so it must always be a list. */
    @Test
    void choicesFallBackToTheFewestAllowed() {
        assertEquals(List.of("A"), choices(1, 1).fallback());
        assertEquals(List.of("A", "B"), choices(2, 3).fallback());
        assertEquals(List.of(), choices(0, 1).fallback());
        assertEquals(List.of(), choices(-1, -1).fallback(), "Forge's reveal(): nothing to choose");
    }

    private RequestMapper.Prepared choices(int min, int max) {
        // (String message, int min, int max, List<T> choices, List<T> selected, FSerializableFunction display)
        return mapper.prepare(
                ProtocolMethod.getChoices, new Object[] {"Choose", min, max, List.of("A", "B", "C"), null, null});
    }

    @Test
    void singleEntityMandatoryNeedsOne() {
        RequestMapper.Prepared p = mapper.prepare(
                ProtocolMethod.chooseSingleEntityForEffect, new Object[] {"Choose a player", players(2), null, false});
        assertEquals(1, ((RequestPayload.Choose) p.payload()).min());
        assertRefused(p, new ReplyValue.Indices(List.of()));
        assertEquals(10, ((PlayerView) p.fallback()).getId(), "no answer: the first one");
    }

    @Test
    void severalEntitiesWithinForgesLimits() {
        List<Object> players = players(3);
        // (String title, List<GameEntityView> options, int min, int max, DelayedReveal reveal)
        RequestMapper.Prepared p = mapper.prepare(
                ProtocolMethod.chooseEntitiesForEffect, new Object[] {"Choose players", players, 1, 2, null});
        RequestPayload.Choose request = assertInstanceOf(RequestPayload.Choose.class, p.payload());
        assertEquals(1, request.min());
        assertEquals(2, request.max());
        assertEquals(List.of(players.get(2), players.get(0)), p.convert().apply(new ReplyValue.Indices(List.of(2, 0))));
        assertRefused(p, new ReplyValue.Indices(List.of(0, 1, 2)));
        assertRefused(p, new ReplyValue.Indices(List.of(1, 1)));
    }

    @Test
    void genericAmountRefusesWrongAnswers() {
        Map<Object, Integer> targets = new LinkedHashMap<>();
        targets.put("A", 3);
        targets.put("B", 3);
        // (CardView source, Map<Object, Integer> targets, int amount, boolean atLeastOne, String label)
        RequestMapper.Prepared p =
                mapper.prepare(ProtocolMethod.assignGenericAmount, new Object[] {null, targets, 3, false, "counters"});
        RequestPayload.Distribute request = assertInstanceOf(RequestPayload.Distribute.class, p.payload());
        assertEquals(3, request.total());
        assertEquals("counters", request.text(), "Forge's label; no source card here to name");
        assertEquals(false, request.maySkip());
        assertRefused(p, new ReplyValue.Amounts(null)); // cannot be skipped
        assertRefused(p, new ReplyValue.Amounts(List.of(3))); // one amount per target
        assertRefused(p, new ReplyValue.Amounts(List.of(2, 2))); // must add up to 3
        assertRefused(p, new ReplyValue.Amounts(List.of(4, -1))); // no negative amounts
        List<Integer> withNull = new ArrayList<>();
        withNull.add(3);
        withNull.add(null);
        assertRefused(p, new ReplyValue.Amounts(withNull));
        assertRefused(p, new ReplyValue.Indices(List.of(0)));
        assertEquals(Map.of("A", 1, "B", 2), p.convert().apply(new ReplyValue.Amounts(List.of(1, 2))));
        assertEquals(Map.of("A", 3, "B", 0), p.fallback(), "no answer: everything on the first");
    }

    /** "At least one each" (e.g. counters on several targets): Forge reads every target's amount from the answer. */
    @Test
    void genericAmountFallbackGivesEachTargetItsLeast() {
        Map<Object, Integer> targets = new LinkedHashMap<>();
        targets.put("A", 5);
        targets.put("B", 5);
        targets.put("C", 5);
        RequestMapper.Prepared p =
                mapper.prepare(ProtocolMethod.assignGenericAmount, new Object[] {null, targets, 5, true, "counters"});
        assertEquals(Map.of("A", 3, "B", 1, "C", 1), p.fallback());
    }

    private List<Object> players(int n) {
        List<Object> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            out.add(new PlayerView(10 + i, tracker));
        }
        return out;
    }

    private static void assertRefused(RequestMapper.Prepared p, ReplyValue reply) {
        assertThrows(IllegalArgumentException.class, () -> p.convert().apply(reply));
    }
}
