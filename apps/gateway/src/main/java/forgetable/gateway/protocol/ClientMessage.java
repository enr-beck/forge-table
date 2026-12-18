package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/** Browser -> gateway. The JSON field "type" selects the variant. Mirrors ClientMessage in messages.ts. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
        @JsonSubTypes.Type(value = ClientMessage.StartVsAi.class, name = "startVsAi"),
        @JsonSubTypes.Type(value = ClientMessage.Action.class, name = "action"),
        @JsonSubTypes.Type(value = ClientMessage.Reply.class, name = "reply"),
        @JsonSubTypes.Type(value = ClientMessage.Ping.class, name = "ping"),
})
public sealed interface ClientMessage {

    /** Decks are plain text lists. aiDeck null = gateway default (FT_AI_DECK). */
    record StartVsAi(String playerName, String deck, String aiDeck) implements ClientMessage {
    }

    record Action(ClientAction action) implements ClientMessage {
    }

    record Reply(int requestId, ReplyValue value) implements ClientMessage {
    }

    record Ping() implements ClientMessage {
    }
}
