package forgetable.gateway.forge;

import forge.game.card.CardView;
import forge.game.card.CardView.CardStateView;
import java.util.ArrayList;
import java.util.List;

/**
 * Which combat damage splits Forge accepts. Forge's engine takes every answer; the check sits in its desktop
 * dialog (VAssignCombatDamage), which the gateway replaces. So this is that dialog's check and nothing else,
 * with the numbers Forge supplies (lethal damage, keywords). Keep it in step when updating Forge.
 *
 * @param lethal        damage each creature needs before the next target may get any, in Forge's order
 * @param defenderToo   the attacked player or planeswalker is a target as well, after the creatures
 * @param creaturesFree damage may go to the creatures in any order (Forge's overrideOrder, the normal case)
 * @param allFree       no limits at all ("divided as you choose")
 */
record CombatDamageSplit(List<Integer> lethal, boolean defenderToo, boolean creaturesFree, boolean allFree) {

    static CombatDamageSplit of(
            CardView attacker, List<CardView> creatures, boolean hasDefender, boolean overrideOrder) {
        CardStateView state = attacker.getCurrentState();
        boolean allFree = state.hasDivideDamage() && overrideOrder;
        List<Integer> lethal = new ArrayList<>();
        for (CardView creature : creatures) {
            lethal.add(damageToKill(creature, state.hasDeathtouch()));
        }
        boolean defenderToo = hasDefender && (state.hasTrample() || allFree);
        return new CombatDamageSplit(lethal, defenderToo, overrideOrder, allFree);
    }

    /** As VAssignCombatDamage.getDamageToKill. A planeswalker is among the creatures with "trample over planeswalkers". */
    private static int damageToKill(CardView card, boolean deathtouch) {
        if (card.getCurrentState().isPlaneswalker()) {
            return Integer.parseInt(card.getCurrentState().getLoyalty());
        }
        int lethal = Math.max(0, card.getLethalDamage());
        return deathtouch ? Math.min(lethal, 1) : lethal;
    }

    /** What kills each target, for the dialog; null for the defender. (List.of would refuse the null.) */
    List<Integer> lethalPerTarget() {
        List<Integer> result = new ArrayList<>(lethal);
        if (defenderToo) {
            result.add(null);
        }
        return result;
    }

    /**
     * The split of Forge's "Auto" button (VAssignCombatDamage.initialAssignDamage): lethal damage for one
     * creature after the other while there is enough, the rest to the last target.
     */
    List<Integer> suggest(int total) {
        List<Integer> amounts = new ArrayList<>();
        int left = total;
        for (int needed : lethal) {
            int amount = Math.min(needed, left);
            amounts.add(amount);
            left -= amount;
        }
        if (defenderToo) {
            amounts.add(0);
        }
        int last = amounts.size() - 1;
        amounts.set(last, amounts.get(last) + left);
        return amounts;
    }

    /**
     * The first creature that must get more damage before this split is allowed, or -1 if it is fine.
     * amounts: one per creature, then the defender's if it is a target.
     */
    int firstShort(List<Integer> amounts) {
        if (allFree) {
            return -1;
        }
        int shortOne = -1;
        for (int i = 0; i < amounts.size(); i++) {
            boolean isDefender = i == lethal.size();
            if (shortOne >= 0 && amounts.get(i) > 0 && (isDefender || !creaturesFree)) {
                return shortOne;
            }
            if (shortOne < 0 && !isDefender && amounts.get(i) < lethal.get(i)) {
                shortOne = i;
            }
        }
        return -1;
    }
}
