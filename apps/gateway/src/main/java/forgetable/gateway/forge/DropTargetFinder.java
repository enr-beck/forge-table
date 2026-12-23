package forgetable.gateway.forge;

import forge.game.GameEntity;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.input.InputPassPriority;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.protocol.DropTargets;
import forgetable.gateway.protocol.EntityRef;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/**
 * The possible targets of the player's actionable hand cards (phase 047), so that a dragged card lights up and accepts
 * only those. Everything comes from Forge: for each spell ability of the card and each of its sub-abilities,
 * TargetRestrictions.getAllCandidates, the same walk Forge's AI makes before it plays a card
 * (ComputerUtilAbility.isFullyTargetable). Display help only: what is cast and targeted is still decided by Forge's
 * prompts after the drop.
 */
final class DropTargetFinder {

    private DropTargetFinder() {}

    /**
     * One entry per actionable hand card whose targets Forge could tell; empty unless Forge waits for this player's
     * priority (only then can a card be dragged). A card is left out, meaning "any target", when one of its spells is
     * modal (the mode, and so the target, is chosen on casting) or Forge throws while looking (the game moved on).
     *
     * @param toRef turns a card or player into a reference in this player's state, or null when it is not part of it
     */
    static List<DropTargets> find(Object controller, List<Integer> actionableIds, Function<Object, EntityRef> toRef) {
        if (!(controller instanceof PlayerControllerHuman human)
                || !(human.getInputQueue().getInput() instanceof InputPassPriority)) {
            return List.of();
        }
        Player player = human.getPlayer();
        List<DropTargets> out = new ArrayList<>();
        for (Card card : player.getCardsIn(ZoneType.Hand)) {
            EntityRef self = toRef.apply(card.getView());
            if (self == null || !actionableIds.contains(self.id())) {
                continue;
            }
            try {
                List<EntityRef> targets = targetsOf(card, player, toRef);
                if (targets != null) {
                    out.add(new DropTargets(self.id(), targets));
                }
            } catch (RuntimeException e) {
                // Read while the game thread changes things: leave the card out, any drop is then accepted.
            }
        }
        return out;
    }

    /** The targets of all the card's spells together; null when they cannot be told before casting. */
    private static List<EntityRef> targetsOf(Card card, Player player, Function<Object, EntityRef> toRef) {
        List<EntityRef> out = new ArrayList<>();
        // removeUnplayable = true: only what the player could cast now, as in Forge's actionable scan.
        for (SpellAbility sa : card.getAllPossibleAbilities(player, true)) {
            if (sa.isManaAbility() || sa.isLandAbility()) {
                continue;
            }
            if (sa.getApi() == ApiType.Charm) {
                return null;
            }
            if (sa.getActivatingPlayer() == null) {
                sa.setActivatingPlayer(player); // passed on to the sub-abilities
            }
            for (SpellAbility sub = sa; sub != null; sub = sub.getSubAbility()) {
                if (!sub.usesTargeting()) {
                    continue;
                }
                for (GameEntity entity : sub.getTargetRestrictions().getAllCandidates(sub)) {
                    Object view =
                            entity instanceof Card c ? c.getView() : entity instanceof Player p ? p.getView() : null;
                    EntityRef ref = view == null ? null : toRef.apply(view);
                    if (ref != null && !out.contains(ref)) {
                        out.add(ref);
                    }
                }
            }
        }
        return out;
    }
}
