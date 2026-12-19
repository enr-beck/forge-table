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

    private static RequestMapper.Prepared divideFive(boolean atLeastOne) {
        Map<Object, Integer> targets = new LinkedHashMap<>(); // keeps the order: A, B
        targets.put("A", 5);
        targets.put("B", 5);
        RequestMapper mapper = new RequestMapper(new ViewProjector(null, null, ""));
        return mapper.prepare(
                ProtocolMethod.assignGenericAmount, new Object[] {null, targets, 5, atLeastOne, "damage"});
    }

    private static ReplyValue amounts(Integer... n) {
        return new ReplyValue.Amounts(List.of(n));
    }
}
