package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** The player's answer to a request. The JSON field "kind" selects the variant. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = ReplyValue.Confirm.class, name = "confirm"),
    @JsonSubTypes.Type(value = ReplyValue.Indices.class, name = "indices"),
    @JsonSubTypes.Type(value = ReplyValue.Text.class, name = "text"),
    @JsonSubTypes.Type(value = ReplyValue.Arrangement.class, name = "arrangement"),
    @JsonSubTypes.Type(value = ReplyValue.Amounts.class, name = "amounts"),
})
public sealed interface ReplyValue {

    record Confirm(boolean yes) implements ReplyValue {}

    record Indices(List<Integer> indices) implements ReplyValue {}

    /** text null = cancel. */
    record Text(String text) implements ReplyValue {}

    /** Indices into the request's cards, in library order: the first of top is drawn first. */
    record Arrangement(List<Integer> top, List<Integer> bottom) implements ReplyValue {}

    /** amounts null = skip (only if the request allows it). */
    record Amounts(List<Integer> amounts) implements ReplyValue {}
}
