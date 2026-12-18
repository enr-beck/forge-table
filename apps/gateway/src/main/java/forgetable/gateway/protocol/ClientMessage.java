package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/** Browser -> gateway. The JSON field "type" selects the variant. Mirrors ClientMessage in messages.ts. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
        @JsonSubTypes.Type(value = ClientMessage.StartVsAi.class, name = "startVsAi"),
        @JsonSubTypes.Type(value = ClientMessage.CreateRoom.class, name = "createRoom"),
        @JsonSubTypes.Type(value = ClientMessage.JoinRoom.class, name = "joinRoom"),
        @JsonSubTypes.Type(value = ClientMessage.Resume.class, name = "resume"),
        @JsonSubTypes.Type(value = ClientMessage.SetDeck.class, name = "setDeck"),
        @JsonSubTypes.Type(value = ClientMessage.SetReady.class, name = "setReady"),
        @JsonSubTypes.Type(value = ClientMessage.LeaveRoom.class, name = "leaveRoom"),
        @JsonSubTypes.Type(value = ClientMessage.Action.class, name = "action"),
        @JsonSubTypes.Type(value = ClientMessage.Reply.class, name = "reply"),
        @JsonSubTypes.Type(value = ClientMessage.Ping.class, name = "ping"),
})
public sealed interface ClientMessage {

    /**
     * Decks are plain text lists. aiDeck null = gateway default (FT_AI_DECK).
     * Deprecated: replaced by CreateRoom with opponent "ai"; removed once vs AI runs through rooms.
     */
    record StartVsAi(String playerName, String deck, String aiDeck) implements ClientMessage {
    }

    /** opponent is "human" or "ai"; aiDeck null = gateway default (FT_AI_DECK). */
    record CreateRoom(String playerName, String opponent, String aiDeck) implements ClientMessage {
    }

    /** code is case-insensitive. */
    record JoinRoom(String code, String playerName) implements ClientMessage {
    }

    record Resume(String token) implements ClientMessage {
    }

    record SetDeck(String deck) implements ClientMessage {
    }

    record SetReady(boolean ready) implements ClientMessage {
    }

    record LeaveRoom() implements ClientMessage {
    }

    record Action(ClientAction action) implements ClientMessage {
    }

    record Reply(int requestId, ReplyValue value) implements ClientMessage {
    }

    record Ping() implements ClientMessage {
    }
}
