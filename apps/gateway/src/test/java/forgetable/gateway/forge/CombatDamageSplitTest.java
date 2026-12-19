package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Same answers as Forge's desktop dialog (VAssignCombatDamage.checkDamageQueue). -1 = the split is fine. */
class CombatDamageSplitTest {

    /** Two blockers that need 2 and 3 damage; the last amount goes to the defending player. */
    @Test
    void tramplerMustKillAllBlockersFirst() {
        CombatDamageSplit split = new CombatDamageSplit(List.of(2, 3), true, true, false);
        assertEquals(0, split.firstShort(List.of(0, 3, 3)));
        assertEquals(1, split.firstShort(List.of(2, 2, 2)));
        assertEquals(-1, split.firstShort(List.of(2, 3, 1)));
        assertEquals(-1, split.firstShort(List.of(6, 0, 0)));
    }

    @Test
    void blockersAreFreeAmongThemselves() {
        CombatDamageSplit split = new CombatDamageSplit(List.of(2, 3), false, true, false);
        assertEquals(-1, split.firstShort(List.of(1, 1)));
        assertEquals(-1, split.firstShort(List.of(0, 2)));
    }

    /** Forge's older rules option: the blockers are in an order. */
    @Test
    void orderedBlockersAreKilledInOrder() {
        CombatDamageSplit split = new CombatDamageSplit(List.of(2, 3), false, false, false);
        assertEquals(0, split.firstShort(List.of(1, 1)));
        assertEquals(-1, split.firstShort(List.of(2, 1)));
        assertEquals(-1, split.firstShort(List.of(1, 0)));
    }

    /** As Forge's "Auto" button: lethal damage in order, the rest to the last target. */
    @Test
    void suggestsLethalDamageInOrderAndTheRestToTheLastTarget() {
        CombatDamageSplit trample = new CombatDamageSplit(List.of(2, 3), true, true, false);
        assertEquals(List.of(2, 3, 2), trample.suggest(7));
        assertEquals(List.of(2, 2, 0), trample.suggest(4));
        assertEquals(List.of(1, 0, 0), trample.suggest(1));
        CombatDamageSplit noTrample = new CombatDamageSplit(List.of(2, 3), false, true, false);
        assertEquals(List.of(2, 5), noTrample.suggest(7));
    }

    /** Whatever the keywords and the order: the suggestion must never be refused. */
    @Test
    void suggestionIsAlwaysAllowed() {
        for (boolean defender : new boolean[] {true, false}) {
            for (boolean free : new boolean[] {true, false}) {
                CombatDamageSplit split = new CombatDamageSplit(List.of(2, 0, 3), defender, free, false);
                for (int total = 1; total <= 8; total++) {
                    List<Integer> amounts = split.suggest(total);
                    assertEquals(-1, split.firstShort(amounts), split + " " + amounts);
                    assertEquals(
                            total, amounts.stream().mapToInt(Integer::intValue).sum());
                }
            }
        }
    }

    @Test
    void theDefenderHasNoLethalDamage() {
        assertEquals(
                Arrays.asList(2, 3, null), new CombatDamageSplit(List.of(2, 3), true, true, false).lethalPerTarget());
        assertEquals(List.of(2, 3), new CombatDamageSplit(List.of(2, 3), false, true, false).lethalPerTarget());
    }

    @Test
    void dividedAsYouChooseHasNoLimits() {
        CombatDamageSplit split = new CombatDamageSplit(List.of(2, 3), true, true, true);
        assertEquals(-1, split.firstShort(List.of(0, 0, 4)));
    }
}
