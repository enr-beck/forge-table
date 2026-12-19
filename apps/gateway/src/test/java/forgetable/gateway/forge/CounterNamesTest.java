package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.google.common.collect.HashMultiset;
import com.google.common.collect.Multiset;
import forge.game.card.CounterEnumType;
import forge.game.card.CounterType;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The counter names the client gets are Forge's display names, not its internal ones (P1P1). */
class CounterNamesTest {

    @Test
    void countersAreSentWithForgesDisplayNames() {
        Multiset<CounterType> counters = HashMultiset.create(); // a set that counts how often each entry is in it
        counters.add(CounterEnumType.P1P1, 2);
        counters.add(CounterEnumType.M1M1);
        counters.add(CounterEnumType.STUN, 3);
        counters.add(CounterType.getType("First Strike"));

        assertEquals(Map.of("+1/+1", 2, "-1/-1", 1, "Stun", 3, "First Strike", 1), ViewProjector.counters(counters));
    }
}
