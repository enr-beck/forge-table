package forge.gamemodes.match.input;

import forge.game.spellability.AlternativeCost;
import forge.game.spellability.OptionalCost;
import forge.game.spellability.SpellAbility;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Reads what Forge's mana payment prompt is about, and works around a mistake in its Auto button. Our class, not
 * Forge's.
 *
 * <p>Java note: the fields it reads are {@code protected} in InputPayMana, which in Java also means
 * "visible to classes in the same package". That is why this one class lives in Forge's package: no patch
 * to vendor/forge needed, and if Forge renames a field, the build fails instead of the game.
 */
public final class PaymentInfo {

    private PaymentInfo() {}

    /**
     * True if the prompt asks for the mana of a spell or ability the player is casting or activating, and
     * mana is the only way to pay. False for
     * <ul>
     * <li>costs while something resolves (echo, "unless you pay", attack taxes): there Cancel means
     * "I do not pay", so paying is a decision;</li>
     * <li>Phyrexian mana: it can be paid with life.</li>
     * </ul>
     */
    public static boolean isOwnManaCost(Input input) {
        return input instanceof InputPayMana pay
                && !pay.effect
                && pay.manaCost != null
                && !pay.manaCost.containsPhyrexianMana();
    }

    /**
     * True if Forge's Auto button would do nothing although it is enabled: the spell is cast by sacrificing a
     * creature that lowers its cost (emerge, the Patrons' "offering"). Forge 2.0.16 tries the payment once to enable
     * the button and forgets the chosen creature while doing so (CostPayment.handleOfferings with test = true); Auto
     * then gives up because "nothing was chosen" (ComputerUtilMana.payManaCost).
     */
    public static boolean autoForgotTheSacrifice(Input input) {
        if (!(input instanceof InputPayMana pay)) {
            return false;
        }
        SpellAbility spell = pay.saPaidFor;
        return spell.isEmerge() && spell.getSacrificedAsEmerge() == null
                || spell.isOffering() && spell.getSacrificedAsOffering() == null;
    }

    /**
     * Presses Auto for such a spell: while Forge pays the mana, the spell does not count as cast with a sacrifice.
     * Nothing is lost by that, the lower cost is already worked out, and Forge's PlaySpellAbility remembers the
     * creature itself and sacrifices it after the payment.
     *
     * <p>Java note: Auto must run on Forge's game thread. {@code invoke} hands it over; the latch makes this thread
     * wait until it is done, so that Forge goes on casting only when the spell is itself again.
     */
    public static void payWithAuto(Input input) throws InterruptedException {
        InputPayMana pay = (InputPayMana) input;
        CountDownLatch done = new CountDownLatch(1);
        pay.game.getAction().invoke(() -> {
            SpellAbility spell = pay.saPaidFor;
            AlternativeCost alternative = spell.getAlternativeCost();
            // Forge hands out its own set here (only typed as Iterable), so changes to it count.
            Set<OptionalCost> optional =
                    (Set<OptionalCost>) spell.getRootAbility().getOptionalCosts();
            boolean offering = optional.remove(OptionalCost.Offering);
            if (spell.isEmerge()) {
                spell.setAlternativeCost(null);
            }
            try {
                pay.selectButtonOK();
            } finally {
                spell.setAlternativeCost(alternative);
                if (offering) {
                    optional.add(OptionalCost.Offering);
                }
                done.countDown();
            }
        });
        done.await(10, TimeUnit.SECONDS);
    }
}
