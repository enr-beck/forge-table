package forgetable.gateway.protocol;

/**
 * One selectable option. label is null for a card the player may not see. mana: the mana symbol of an option that
 * is a colour or a basic land type (phase 056), "W", "U", "B", "R", "G" or "C"; null for every other option.
 */
public record ChoiceOption(String label, EntityRef ref, String mana) {

    /**
     * Most options have no mana symbol. A record may have extra constructors besides the one Java writes for its
     * fields; they must hand on to that one with this(...).
     */
    public ChoiceOption(String label, EntityRef ref) {
        this(label, ref, null);
    }
}
