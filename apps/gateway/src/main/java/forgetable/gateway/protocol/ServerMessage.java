package forgetable.gateway.protocol;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/** Gateway -> browser. The JSON field "type" selects the variant. Mirrors ServerMessage in messages.ts. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
        @JsonSubTypes.Type(value = ServerMessage.Welcome.class, name = "welcome"),
        @JsonSubTypes.Type(value = ServerMessage.State.class, name = "state"),
        @JsonSubTypes.Type(value = ServerMessage.Prompt.class, name = "prompt"),
        @JsonSubTypes.Type(value = ServerMessage.Buttons.class, name = "buttons"),
        @JsonSubTypes.Type(value = ServerMessage.Selection.class, name = "selection"),
        @JsonSubTypes.Type(value = ServerMessage.Request.class, name = "request"),
        @JsonSubTypes.Type(value = ServerMessage.RequestCancelled.class, name = "requestCancelled"),
        @JsonSubTypes.Type(value = ServerMessage.Notice.class, name = "notice"),
        @JsonSubTypes.Type(value = ServerMessage.GameOver.class, name = "gameOver"),
        @JsonSubTypes.Type(value = ServerMessage.ProtocolError.class, name = "error"),
        @JsonSubTypes.Type(value = ServerMessage.Pong.class, name = "pong"),
        @JsonSubTypes.Type(value = ServerMessage.Joined.class, name = "joined"),
        @JsonSubTypes.Type(value = ServerMessage.Room.class, name = "room"),
        @JsonSubTypes.Type(value = ServerMessage.DeckResult.class, name = "deckResult"),
})
public sealed interface ServerMessage {

    record Welcome(int protocolVersion) implements ServerMessage {
    }

    record State(GameState state) implements ServerMessage {
    }

    record Prompt(String text, Integer cardId) implements ServerMessage {
    }

    record Buttons(String okLabel, String cancelLabel, boolean okEnabled, boolean cancelEnabled, boolean focusOk)
            implements ServerMessage {
    }

    /**
     * What the current prompt accepts and marks (Forge setSelection). autoTapIds is the part of actionableIds
     * the Auto button would tap (Forge lists those cards twice in actionable).
     */
    record Selection(List<Integer> cardIds, int min, int max, List<EntityRef> targets, List<EntityRef> chosen,
            List<Integer> actionableIds, List<Integer> autoTapIds) implements ServerMessage {
    }

    record Request(int requestId, RequestPayload request) implements ServerMessage {
    }

    record RequestCancelled(int requestId) implements ServerMessage {
    }

    /** level is "info", "warning" or "error". */
    record Notice(String level, String title, String text) implements ServerMessage {
    }

    record GameOver(String winner) implements ServerMessage {
    }

    /** JSON type "error": something about the client's message was wrong. */
    record ProtocolError(String code, String text) implements ServerMessage {
    }

    record Pong() implements ServerMessage {
    }

    /** Sent once after createRoom/joinRoom. The token lets the client resume its seat later. */
    record Joined(String roomCode, int seat, String token) implements ServerMessage {
    }

    /** phase is "lobby", "playing" or "finished". */
    record Room(String code, String phase, List<SeatState> seats) implements ServerMessage {
    }

    /** Answer to setDeck; text = reason when not ok. */
    record DeckResult(boolean ok, int cardCount, String text) implements ServerMessage {
    }
}
