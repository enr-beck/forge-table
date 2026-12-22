package forge.player;

import forge.ai.ComputerUtilAbility;
import forge.ai.ComputerUtilMana;
import forge.ai.PlayerControllerAi;
import forge.game.cost.CostPartMana;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.spellability.SpellAbilityView;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Which of the abilities Forge offers in "which ability of this card do you want to play?" the player cannot play
 * now (cost not affordable, no target), so that the client can grey them out. Our class, not Forge's.
 *
 * <p>The test is Forge's own, the one behind its "playable" highlight of cards (AvailableActions.cardHasActionable,
 * private there): a mana cost the player can pay (ComputerUtilMana.canPayManaCost) and targets for every part that
 * needs one (ComputerUtilAbility.isFullyTargetable), run under an AI controller so that a cost with X does not ask
 * the player anything.
 *
 * <p>Java note: Forge keeps the abilities behind the offered views in the field {@code spellViewCache}, which is
 * {@code protected} in PlayerControllerHuman; in Java that also means "visible to classes in the same package".
 * That is why this one class lives in Forge's package (like PaymentInfo): no patch to vendor/forge, and if Forge
 * renames the field, the build fails instead of the game.
 */
public final class AbilityChoice {

    private AbilityChoice() {}

    /**
     * The indices of {@code offered} the player cannot play now. Empty when the controller is not a human one or
     * the abilities are unknown. Mana abilities are never in it: Forge offers them while paying, where its test
     * does not apply. If Forge throws while testing (the game moved on), the ability counts as playable.
     */
    public static List<Integer> unplayable(Object controller, List<?> offered) {
        if (!(controller instanceof PlayerControllerHuman human) || human.spellViewCache == null) {
            return List.of();
        }
        Map<SpellAbilityView, SpellAbility> abilities = human.spellViewCache;
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < offered.size(); i++) {
            SpellAbility sa = offered.get(i) instanceof SpellAbilityView view ? abilities.get(view) : null;
            if (sa != null && !sa.isManaAbility() && !playable(sa, human.getPlayer())) {
                out.add(i);
            }
        }
        return out;
    }

    /**
     * The option's text with its mana cost when Forge's own text has none: Forge names a spell cast normally only by
     * card name and type ("Haliya, Guided by Light - Creature 3 / 3"), while warp, cycling or flashback carry their
     * cost in the text already. The cost is Forge's (the ability's pay cost, as {2}{W}); null keeps Forge's text.
     */
    public static String withManaCost(Object controller, Object offered) {
        if (!(controller instanceof PlayerControllerHuman human)
                || human.spellViewCache == null
                || !(offered instanceof SpellAbilityView view)) {
            return null;
        }
        SpellAbility sa = human.spellViewCache.get(view);
        String text = view.toString();
        if (sa == null || text == null || text.contains("{") || !sa.isSpell() || sa.getPayCosts() == null) {
            return null;
        }
        CostPartMana mana = sa.getPayCosts().getCostMana();
        if (mana == null || mana.getMana().isNoCost() || mana.getMana().isZero()) {
            return null;
        }
        return text + " " + mana.getMana().getSimpleString();
    }

    private static boolean playable(SpellAbility sa, Player fallback) {
        if (sa.getActivatingPlayer() == null) {
            sa.setActivatingPlayer(fallback); // as DropTargetFinder: Forge's tests need to know who pays
        }
        Player player = sa.getActivatingPlayer();
        // "Holder": a lambda may not assign to a local variable of the method around it, but to an array element.
        boolean[] result = {true};
        try {
            player.runWithController(
                    () -> result[0] = sa.getView().canPlay()
                            && canAfford(sa, player)
                            && ComputerUtilAbility.isFullyTargetable(sa),
                    new PlayerControllerAi(player.getGame(), player, player.getOriginalLobbyPlayer()));
        } catch (RuntimeException e) {
            return true;
        }
        return result[0];
    }

    /** As AvailableActions.canAfford: no mana cost, nothing to afford. */
    private static boolean canAfford(SpellAbility sa, Player player) {
        if (sa.getPayCosts() == null || !sa.getPayCosts().hasManaCost()) {
            return true;
        }
        return ComputerUtilMana.canPayManaCost(sa, player, 0, false);
    }
}
