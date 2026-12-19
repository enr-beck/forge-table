package forge.gamemodes.match.input;

/**
 * Reads what Forge's mana payment prompt is about. Our class, not Forge's.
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
}
