package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** A click or button press, forwarded to Forge's IGameController. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = ClientAction.SelectCard.class, name = "selectCard"),
    @JsonSubTypes.Type(value = ClientAction.SelectCards.class, name = "selectCards"),
    @JsonSubTypes.Type(value = ClientAction.SelectPlayer.class, name = "selectPlayer"),
    @JsonSubTypes.Type(value = ClientAction.SelectStackItem.class, name = "selectStackItem"),
    @JsonSubTypes.Type(value = ClientAction.Ok.class, name = "ok"),
    @JsonSubTypes.Type(value = ClientAction.Cancel.class, name = "cancel"),
    @JsonSubTypes.Type(value = ClientAction.UseMana.class, name = "useMana"),
    @JsonSubTypes.Type(value = ClientAction.Undo.class, name = "undo"),
    @JsonSubTypes.Type(value = ClientAction.Concede.class, name = "concede"),
    @JsonSubTypes.Type(value = ClientAction.SetPhaseStops.class, name = "setPhaseStops"),
    @JsonSubTypes.Type(value = ClientAction.PassUntilEndOfTurn.class, name = "passUntilEndOfTurn"),
    @JsonSubTypes.Type(value = ClientAction.PassUntilStackEmpty.class, name = "passUntilStackEmpty"),
    @JsonSubTypes.Type(value = ClientAction.PassUntil.class, name = "passUntil"),
    @JsonSubTypes.Type(value = ClientAction.StopPassUntil.class, name = "stopPassUntil"),
    @JsonSubTypes.Type(value = ClientAction.AlwaysAnswer.class, name = "alwaysAnswer"),
    @JsonSubTypes.Type(value = ClientAction.StartAutoYield.class, name = "startAutoYield"),
    @JsonSubTypes.Type(value = ClientAction.StopAutoYield.class, name = "stopAutoYield"),
    @JsonSubTypes.Type(value = ClientAction.AskTip.class, name = "askTip"),
    @JsonSubTypes.Type(value = ClientAction.NextGame.class, name = "nextGame"),
    @JsonSubTypes.Type(value = ClientAction.OfferDraw.class, name = "offerDraw"),
    @JsonSubTypes.Type(value = ClientAction.AnswerDraw.class, name = "answerDraw"),
    @JsonSubTypes.Type(value = ClientAction.ReorderHand.class, name = "reorderHand"),
})
public sealed interface ClientAction {

    record SelectCard(int cardId) implements ClientAction {}

    /** A click on the first card that takes the others along, e.g. a pile of equal attackers (phase 076). */
    record SelectCards(List<Integer> cardIds) implements ClientAction {}

    record SelectPlayer(int playerId) implements ClientAction {}

    /** A stack item Forge offers as a target (IGameController.selectStackItem). */
    record SelectStackItem(int stackId) implements ClientAction {}

    record Ok() implements ClientAction {}

    record Cancel() implements ClientAction {}

    /** color is one of W, U, B, R, G, C. */
    record UseMana(String color) implements ClientAction {}

    record Undo() implements ClientAction {}

    record Concede() implements ClientAction {}

    /** Phases (Forge PhaseType names) where Forge stops with an empty stack; all others are skipped. */
    record SetPhaseStops(List<String> ownTurn, List<String> opponentTurn) implements ClientAction {}

    record PassUntilEndOfTurn() implements ClientAction {}

    /** Pass until the stack is empty (Forge's YieldUpdate.StackYield, ended early by an opponent's spell). */
    record PassUntilStackEmpty() implements ClientAction {}

    /** Pass until this phase of this player's turn (Forge's YieldUpdate.SetMarker, phase 076). */
    record PassUntil(int playerId, String phase) implements ClientAction {}

    /** Ends PassUntil early; Forge's own Cancel button is off from the first turn change on. */
    record StopPassUntil() implements ClientAction {}

    /** Answers the open "you may" question and the same one from now on (Forge's YieldUpdate.TriggerDecision). */
    record AlwaysAnswer(boolean yes) implements ClientAction {}

    /** Pass for this ability whenever it is on top of the stack (Forge's YieldUpdate.CardAutoYield). */
    record StartAutoYield(int stackId) implements ClientAction {}

    /** Ask again; id from GameState.autoYields. */
    record StopAutoYield(int id) implements ClientAction {}

    /** What would Forge's AI play now? Answer: ServerMessage.Tip (phase 020). */
    record AskTip() implements ClientAction {}

    /** Between the games of a match: ready for the next game (Forge's NextGameDecision.CONTINUE). */
    record NextGame() implements ClientAction {}

    /** Offer the other players a draw (Forge's drawOfferAction OFFER, phase 048). */
    record OfferDraw() implements ClientAction {}

    /** Answer an open draw offer (Forge's drawOfferAction ACCEPT or DECLINE). */
    record AnswerDraw(boolean accept) implements ClientAction {}

    /** Move one of the player's own hand cards to position index (Forge's reorderHand). */
    record ReorderHand(int cardId, int index) implements ClientAction {}
}
