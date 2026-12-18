package forgetable.gateway.protocol;

/** One selectable option. label is null for a card the player may not see. */
public record ChoiceOption(String label, EntityRef ref) {
}
