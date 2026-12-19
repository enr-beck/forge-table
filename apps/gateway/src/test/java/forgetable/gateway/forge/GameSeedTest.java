package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.util.MyRandom;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class GameSeedTest {

    private static final String NAME = "forgetable.test.GameSeedTest";

    @AfterEach
    void clear() {
        System.clearProperty(NAME);
    }

    @Test
    void readsTheSeedFromTheProperty() {
        System.setProperty(NAME, "42");
        assertEquals(42, GameSeed.fromProperty(NAME));
    }

    @Test
    void missingOrEmptyMeansRandom() {
        assertTrue(GameSeed.fromProperty(NAME) > 0);
        System.setProperty(NAME, ""); // what Maven passes when sim.seed is not set
        assertTrue(GameSeed.fromProperty(NAME) > 0);
    }

    @Test
    void refusesAnythingButANumber() {
        System.setProperty(NAME, "abc");
        assertThrows(IllegalArgumentException.class, () -> GameSeed.fromProperty(NAME));
    }

    @Test
    void sameSeedGivesTheSameForgeRandomNumbers() {
        GameSeed.apply(7);
        List<Integer> first = draw();
        GameSeed.apply(7);
        assertEquals(first, draw());
    }

    private static List<Integer> draw() {
        return IntStream.range(0, 20)
                .mapToObj(i -> MyRandom.getRandom().nextInt(1000))
                .toList();
    }
}
