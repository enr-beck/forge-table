package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import forgetable.gateway.protocol.ReplyValue;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The list Forge gets back after a scry: top cards, untouched library, bottom cards; and the checks of the reply. */
class ArrangeTest {

    private static final List<String> LIBRARY = List.of("A", "B", "C", "x", "y", "z");
    private static final List<String> LOOKED_AT = List.of("A", "B", "C");

    @Test
    void topThenUntouchedThenBottom() {
        assertEquals(List.of("C", "x", "y", "z", "B", "A"), arranged(List.of(2), List.of(1, 0), true, true));
        assertEquals(List.of("B", "C", "A", "x", "y", "z"), arranged(List.of(1, 2, 0), List.of(), true, true));
        assertEquals(List.of("x", "y", "z", "A", "B", "C"), arranged(List.of(), List.of(0, 1, 2), true, true));
    }

    @Test
    void everyCardGoesToExactlyOnePlace() {
        assertRefused(List.of(0), List.of(1), true, true); // one missing
        assertRefused(List.of(0, 1), List.of(1, 2), true, true); // one twice
        assertRefused(List.of(0, 1, 3), List.of(), true, true); // not one of the cards
        assertRefused(null, List.of(0, 1, 2), true, true);
    }

    @Test
    void onlyThePlacesForgeAllows() {
        assertRefused(List.of(0, 1), List.of(2), true, false);
        assertRefused(List.of(0), List.of(1, 2), false, true);
        assertEquals(LIBRARY, arranged(List.of(0, 1, 2), List.of(), true, false));
    }

    private static List<String> arranged(List<Integer> top, List<Integer> bottom, boolean toTop, boolean toBottom) {
        ReplyValue.Arrangement places = new ReplyValue.Arrangement(top, bottom);
        return RequestMapper.arranged(LIBRARY, LOOKED_AT, places, toTop, toBottom);
    }

    private static void assertRefused(List<Integer> top, List<Integer> bottom, boolean toTop, boolean toBottom) {
        assertThrows(IllegalArgumentException.class, () -> arranged(top, bottom, toTop, toBottom));
    }
}
