package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** A click or button press, forwarded to Forge's IGameController. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = ClientAction.SelectCard.class, name = "selectCard"),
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
    @JsonSubTypes.Type(value = ClientAction.StartAutoYield.class, name = "startAutoYield"),
    @JsonSubTypes.Type(value = ClientAction.StopAutoYield.class, name = "stopAutoYield"),
    @JsonSubTypes.Type(value = ClientAction.AskTip.class, name = "askTip"),
    @JsonSubTypes.Type(value = ClientAction.NextGame.class, name = "nextGame"),
})
public sealed interface ClientAction {

    record SelectCard(int cardId) implements ClientAction {}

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

    /** Pass for this ability whenever it is on top of the stack (Forge's YieldUpdate.CardAutoYield). */
    record StartAutoYield(int stackId) implements ClientAction {}

    /** Ask again; id from GameState.autoYields. */
    record StopAutoYield(int id) implements ClientAction {}

    /** What would Forge's AI play now? Answer: ServerMessage.Tip (phase 020). */
    record AskTip() implements ClientAction {}

    /** Between the games of a match: ready for the next game (Forge's NextGameDecision.CONTINUE). */
    record NextGame() implements ClientAction {}
}
