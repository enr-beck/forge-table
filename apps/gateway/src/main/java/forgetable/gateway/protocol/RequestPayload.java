package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** A question the game asks the player. The JSON field "kind" selects the variant. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = RequestPayload.Confirm.class, name = "confirm"),
    @JsonSubTypes.Type(value = RequestPayload.Choose.class, name = "choose"),
    @JsonSubTypes.Type(value = RequestPayload.Input.class, name = "input"),
    @JsonSubTypes.Type(value = RequestPayload.Order.class, name = "order"),
    @JsonSubTypes.Type(value = RequestPayload.Arrange.class, name = "arrange"),
    @JsonSubTypes.Type(value = RequestPayload.Distribute.class, name = "distribute"),
    @JsonSubTypes.Type(value = RequestPayload.Sideboard.class, name = "sideboard"),
})
public sealed interface RequestPayload {

    record Confirm(
            String title, String text, List<Integer> cardIds, String yesLabel, String noLabel, boolean defaultYes)
            implements RequestPayload {}

    /** sourceId: the card the choice is about (only for "which ability of this card?"), else null. */
    /**
     * shownCards = the cards of options that are not in the state, because Forge shows them to this player only
     * for this choice (e.g. a card revealed from a library for explore), and the card on the stack whose modes are
     * the options. format: for a list of card names, which
     * of them belong to the narrowest format of this player's deck (ChoiceFormat); null for every other choice.
     * unplayable: for "which ability of this card?", the indices of the options Forge's "playable" test rejects
     * (forge.player.AbilityChoice); empty for every other choice.
     */
    record Choose(
            String title,
            String text,
            int min,
            int max,
            List<ChoiceOption> options,
            Integer sourceId,
            List<CardState> shownCards,
            CardNameFormat format,
            List<Integer> unplayable)
            implements RequestPayload {}

    record Input(String title, String text, String initial, boolean numeric, List<String> suggestions)
            implements RequestPayload {}

    /**
     * shownCards: as in {@link Choose}. simultaneousAbilities: the order in which this player's abilities that
     * triggered at the same time go on the stack (phase 046); the client may answer it by itself.
     */
    record Order(
            String title,
            String text,
            int min,
            int max,
            List<ChoiceOption> items,
            List<CardState> shownCards,
            boolean simultaneousAbilities)
            implements RequestPayload {}

    /**
     * Put cards back on the top or the bottom of the library (scry, phase 026). cards = only the ones the player
     * looks at, in library order; toTop / toBottom = the places Forge allows, at least one.
     */
    record Arrange(String title, String text, List<CardState> cards, boolean toTop, boolean toBottom)
            implements RequestPayload {}

    /**
     * Split total among targets, each getting at least least (phase 066; 0 = a target may get nothing). Only for combat damage (phase 017, otherwise null), one entry per target:
     * lethal = what kills it (null for the defending player), suggested = a split Forge accepts, to start from.
     */
    record Distribute(
            String title,
            String text,
            Integer sourceId,
            int total,
            int least,
            boolean maySkip,
            List<ChoiceOption> targets,
            List<Integer> lethal,
            List<Integer> suggested)
            implements RequestPayload {}

    /**
     * Between the games of a match (phase 012): Forge asks for the main deck of the next game.
     * Reply: indices into main followed by sideboard (main.size() + i = sideboard card i) = the new main deck.
     */
    record Sideboard(String title, String text, List<DraftCard> main, List<DraftCard> sideboard)
            implements RequestPayload {}
}
