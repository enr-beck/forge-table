package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import forge.gamemodes.net.ProtocolMethod;
import forgetable.gateway.protocol.ReplyValue;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Forge's "at least one each" (e.g. damage divided among targets) holds for the player's answer. */
class DistributeTest {

    @Test
    void everyTargetGetsAtLeastOneWhenForgeSaysSo() {
        RequestMapper.Prepared divided = divideFive(true);
        assertThrows(IllegalArgumentException.class, () -> divided.convert().apply(amounts(5, 0)));
        assertEquals(Map.of("A", 4, "B", 1), divided.convert().apply(amounts(4, 1)));
    }

    @Test
    void zeroIsFineOtherwise() {
        assertEquals(Map.of("A", 5, "B", 0), divideFive(false).convert().apply(amounts(5, 0)));
    }

    /** As an int the first three add up to exactly 5: the sum runs over the largest int and starts again from below. */
    @Test
    void hugeAmountsAreRefused() {
        RequestMapper.Prepared divided = divideFive(false, "A", "B", "C");
        assertThrows(
                IllegalArgumentException.class,
                () -> divided.convert().apply(amounts(Integer.MAX_VALUE, Integer.MAX_VALUE, 7)));
        assertThrows(IllegalArgumentException.class, () -> divided.convert().apply(amounts(6, 0, 0)));
        assertEquals(Map.of("A", 2, "B", 2, "C", 1), divided.convert().apply(amounts(2, 2, 1)));
    }

    private static RequestMapper.Prepared divideFive(boolean atLeastOne) {
        return divideFive(atLeastOne, "A", "B");
    }

    private static RequestMapper.Prepared divideFive(boolean atLeastOne, String... names) {
        Map<Object, Integer> targets = new LinkedHashMap<>(); // keeps the order: A, B, ...
        for (String name : names) {
            targets.put(name, 5);
        }
        RequestMapper mapper = new RequestMapper(new ViewProjector(null, null, ""));
        return mapper.prepare(
                ProtocolMethod.assignGenericAmount, new Object[] {null, targets, 5, atLeastOne, "damage"});
    }

    private static ReplyValue amounts(Integer... n) {
        return new ReplyValue.Amounts(List.of(n));
    }
}
